
import React from 'react';
import { SessionStatus } from '../types';

interface FlowOrbProps {
  status: SessionStatus;
}

const statusConfig = {
  [SessionStatus.IDLE]: {
    orbColor: 'bg-gray-700',
    glowColor: 'border-gray-500',
    animation: 'animate-pulse',
    text: 'Tap to Start Flow',
  },
  [SessionStatus.CONNECTING]: {
    orbColor: 'bg-yellow-600',
    glowColor: 'border-yellow-400',
    animation: 'animate-spin',
    text: 'Connecting...',
  },
  [SessionStatus.LISTENING]: {
    orbColor: 'bg-blue-600',
    glowColor: 'border-blue-400',
    animation: 'animate-pulse-glow',
    text: 'Listening...',
  },
  [SessionStatus.PROCESSING]: {
    orbColor: 'bg-purple-600',
    glowColor: 'border-purple-400',
    animation: 'animate-spin',
    text: 'Thinking...',
  },
  [SessionStatus.SPEAKING]: {
    orbColor: 'bg-teal-500',
    glowColor: 'border-teal-300',
    animation: 'animate-pulse',
    text: 'Flowing...',
  },
  [SessionStatus.ERROR]: {
    orbColor: 'bg-red-700',
    glowColor: 'border-red-500',
    animation: '',
    text: 'Error',
  },
};

const FlowOrb: React.FC<FlowOrbProps> = ({ status }) => {
  const config = statusConfig[status];

  return (
    <div className="relative flex flex-col items-center justify-center w-64 h-64 sm:w-80 sm:h-80">
      <div
        className={`absolute w-full h-full rounded-full border-4 ${config.glowColor} opacity-30 blur-lg transition-all duration-500 ${config.animation}`}
      />
      <div
        className={`absolute w-full h-full rounded-full ${config.orbColor} transition-all duration-500`}
      />
      <div className="relative text-center text-white z-10">
        <p className="text-xl font-semibold tracking-wider">{config.text}</p>
      </div>
    </div>
  );
};

export default FlowOrb;
