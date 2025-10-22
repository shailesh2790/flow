
import React, { useState, useRef, useCallback } from 'react';
import { GoogleGenAI, LiveSession, LiveServerMessage, Modality, Blob } from '@google/genai';
import { TranscriptMessage, SessionStatus } from './types';
import { encode, decode, decodeAudioData } from './utils/audio';
import FlowOrb from './components/FlowOrb';
import TranscriptDisplay from './components/TranscriptDisplay';

// Polyfill for webkitAudioContext
// FIX: Property 'webkitAudioContext' does not exist on type 'Window & typeof globalThis'. Cast to any to fix.
const AudioContext = window.AudioContext || (window as any).webkitAudioContext;

function createBlob(data: Float32Array): Blob {
  const l = data.length;
  const int16 = new Int16Array(l);
  for (let i = 0; i < l; i++) {
    int16[i] = data[i] * 32768;
  }
  return {
    data: encode(new Uint8Array(int16.buffer)),
    mimeType: 'audio/pcm;rate=16000',
  };
}

const App: React.FC = () => {
  const [status, setStatus] = useState<SessionStatus>(SessionStatus.IDLE);
  const [transcripts, setTranscripts] = useState<TranscriptMessage[]>([]);
  const [error, setError] = useState<string | null>(null);

  const sessionPromiseRef = useRef<Promise<LiveSession> | null>(null);
  const inputAudioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const userInputStreamRef = useRef<MediaStream | null>(null);
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const playingAudioSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextAudioStartTimeRef = useRef<number>(0);

  const handleToggleSession = async () => {
    if (status !== SessionStatus.IDLE && status !== SessionStatus.ERROR) {
      await stopSession();
    } else {
      await startSession();
    }
  };

  const updateTranscript = (speaker: 'user' | 'model', text: string, isFinal: boolean) => {
    setTranscripts(prev => {
      const lastMessage = prev[prev.length - 1];
      if (lastMessage && !lastMessage.isFinal && lastMessage.speaker === speaker) {
        const updatedMessages = [...prev];
        updatedMessages[prev.length - 1] = { ...lastMessage, text: lastMessage.text + text, isFinal };
        return updatedMessages;
      } else {
        return [...prev, { id: Date.now().toString(), speaker, text, isFinal }];
      }
    });
  };

  const startSession = async () => {
    setError(null);
    setStatus(SessionStatus.CONNECTING);
    setTranscripts([]);
    
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      userInputStreamRef.current = stream;

      inputAudioContextRef.current = new AudioContext({ sampleRate: 16000 });
      outputAudioContextRef.current = new AudioContext({ sampleRate: 24000 });

      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });
      sessionPromiseRef.current = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        callbacks: {
          onopen: () => {
            console.log('Session opened.');
            setStatus(SessionStatus.LISTENING);
            const source = inputAudioContextRef.current!.createMediaStreamSource(stream);
            const scriptProcessor = inputAudioContextRef.current!.createScriptProcessor(4096, 1, 1);
            scriptProcessorRef.current = scriptProcessor;

            scriptProcessor.onaudioprocess = (audioProcessingEvent) => {
              const inputData = audioProcessingEvent.inputBuffer.getChannelData(0);
              // FIX: Use the createBlob helper and rely on the session promise resolving,
              // using optional chaining to prevent crashes on race conditions,
              // as per Gemini API guidelines.
              const pcmBlob: Blob = createBlob(inputData);
              
              sessionPromiseRef.current?.then((session) => {
                session.sendRealtimeInput({ media: pcmBlob });
              });
            };
            source.connect(scriptProcessor);
            scriptProcessor.connect(inputAudioContextRef.current!.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
            // Handle transcriptions
            if (message.serverContent?.inputTranscription) {
              const { text, isFinal } = message.serverContent.inputTranscription;
              updateTranscript('user', text, isFinal);
              if(isFinal) setStatus(SessionStatus.PROCESSING);
              else setStatus(SessionStatus.LISTENING);
            }
            if (message.serverContent?.outputTranscription) {
              const { text, isFinal } = message.serverContent.outputTranscription;
              updateTranscript('model', text, isFinal);
            }
            if (message.serverContent?.turnComplete) {
              setStatus(SessionStatus.LISTENING);
            }

            // Handle audio playback
            const audioData = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
            if (audioData) {
              setStatus(SessionStatus.SPEAKING);
              const outputCtx = outputAudioContextRef.current!;
              nextAudioStartTimeRef.current = Math.max(nextAudioStartTimeRef.current, outputCtx.currentTime);

              const audioBuffer = await decodeAudioData(decode(audioData), outputCtx, 24000, 1);
              const source = outputCtx.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(outputCtx.destination);
              
              // FIX: Use addEventListener instead of onended property to align with guidelines.
              source.addEventListener('ended', () => {
                playingAudioSourcesRef.current.delete(source);
                if (playingAudioSourcesRef.current.size === 0) {
                  setStatus(SessionStatus.LISTENING);
                }
              });
              
              source.start(nextAudioStartTimeRef.current);
              nextAudioStartTimeRef.current += audioBuffer.duration;
              playingAudioSourcesRef.current.add(source);
            }

             if (message.serverContent?.interrupted) {
                for (const source of playingAudioSourcesRef.current.values()) {
                    source.stop();
                }
                playingAudioSourcesRef.current.clear();
                nextAudioStartTimeRef.current = 0;
            }
          },
          onerror: (e: ErrorEvent) => {
            console.error('Session error:', e);
            setError(`Session error: ${e.message}`);
            setStatus(SessionStatus.ERROR);
            stopSession();
          },
          onclose: () => {
            console.log('Session closed.');
            stopSession();
          },
        },
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } } },
          systemInstruction: "You are a 'Flow State' coach. Your goal is to help me stay focused on my creative work. Keep your responses concise, encouraging, and on-topic. Ask clarifying questions to help me think deeper, but avoid long conversations. You are my partner in achieving deep work.",
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        },
      });
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'An unknown error occurred';
      console.error('Failed to start session:', errorMessage);
      setError(`Failed to start session: ${errorMessage}`);
      setStatus(SessionStatus.ERROR);
    }
  };

  const stopSession = useCallback(async () => {
    if (sessionPromiseRef.current) {
        const session = await sessionPromiseRef.current;
        session.close();
        sessionPromiseRef.current = null;
    }

    if(scriptProcessorRef.current) {
        scriptProcessorRef.current.disconnect();
        scriptProcessorRef.current = null;
    }

    userInputStreamRef.current?.getTracks().forEach(track => track.stop());
    userInputStreamRef.current = null;

    if (inputAudioContextRef.current) {
        await inputAudioContextRef.current.close();
        inputAudioContextRef.current = null;
    }
    if (outputAudioContextRef.current) {
        await outputAudioContextRef.current.close();
        outputAudioContextRef.current = null;
    }

    for (const source of playingAudioSourcesRef.current.values()) {
        source.stop();
    }
    playingAudioSourcesRef.current.clear();
    nextAudioStartTimeRef.current = 0;
    
    setStatus(SessionStatus.IDLE);
  }, []);

  return (
    <div className="flex flex-col items-center justify-between h-screen bg-gradient-to-b from-gray-900 to-black p-4 sm:p-6 text-gray-200">
      <header className="w-full max-w-4xl text-center">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">FlowState AI</h1>
        <p className="text-md sm:text-lg text-gray-400 mt-1">Your personal deep work companion.</p>
      </header>

      {transcripts.length > 0 && <TranscriptDisplay messages={transcripts} />}
      
      {error && <div className="bg-red-900 border border-red-500 text-red-200 px-4 py-2 rounded-md my-4">{error}</div>}

      <footer className="flex flex-col items-center justify-center p-4">
        <button onClick={handleToggleSession} className="rounded-full focus:outline-none focus:ring-4 focus:ring-blue-500/50">
          <FlowOrb status={status} />
        </button>
      </footer>
    </div>
  );
};

export default App;
