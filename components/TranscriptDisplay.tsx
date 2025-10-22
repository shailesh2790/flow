
import React from 'react';
import { TranscriptMessage } from '../types';

interface TranscriptDisplayProps {
  messages: TranscriptMessage[];
}

const TranscriptDisplay: React.FC<TranscriptDisplayProps> = ({ messages }) => {
  return (
    <div className="w-full max-w-4xl flex-grow overflow-y-auto p-4 space-y-4">
      {messages.map((msg) => (
        <div
          key={msg.id}
          className={`flex items-start gap-3 ${
            msg.speaker === 'user' ? 'justify-end' : 'justify-start'
          }`}
        >
          {msg.speaker === 'model' && (
            <div className="w-8 h-8 rounded-full bg-teal-500 flex-shrink-0 flex items-center justify-center font-bold">
              A
            </div>
          )}
          <div
            className={`max-w-xl rounded-lg px-4 py-2 shadow-md transition-opacity duration-300 ${
              msg.speaker === 'user'
                ? 'bg-blue-600 text-white'
                : 'bg-gray-700 text-gray-200'
            } ${msg.isFinal ? 'opacity-100' : 'opacity-60'}`}
          >
            <p>{msg.text}</p>
          </div>
          {msg.speaker === 'user' && (
            <div className="w-8 h-8 rounded-full bg-blue-600 flex-shrink-0 flex items-center justify-center font-bold">
              U
            </div>
          )}
        </div>
      ))}
    </div>
  );
};

export default TranscriptDisplay;
