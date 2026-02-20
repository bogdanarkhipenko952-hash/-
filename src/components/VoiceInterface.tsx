import React, { useState, useEffect, useRef } from 'react';
import { Mic, MicOff, X, Volume2, VolumeX } from 'lucide-react';
import { GoogleGenAI, LiveServerMessage, Modality } from "@google/genai";
import { VOICE_MODEL } from '../services/gemini';
import { motion, AnimatePresence } from 'motion/react';

interface VoiceInterfaceProps {
  onClose: () => void;
}

export function VoiceInterface({ onClose }: VoiceInterfaceProps) {
  const [isActive, setIsActive] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [status, setStatus] = useState<'connecting' | 'listening' | 'speaking' | 'idle'>('connecting');
  const audioContextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sessionRef = useRef<any>(null);
  const audioQueue = useRef<Int16Array[]>([]);
  const isPlaying = useRef(false);

  useEffect(() => {
    startSession();
    return () => {
      stopSession();
    };
  }, []);

  const startSession = async () => {
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });
      
      const session = await ai.live.connect({
        model: VOICE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Zephyr" } },
          },
          systemInstruction: "Вы — полезный ИИ-помощник в голосовом разговоре. Ваши ответы должны быть краткими и естественными.",
        },
        callbacks: {
          onopen: () => {
            setStatus('listening');
            setIsActive(true);
            setupAudioInput();
          },
          onmessage: async (message: LiveServerMessage) => {
            if (message.serverContent?.modelTurn?.parts[0]?.inlineData) {
              const base64Audio = message.serverContent.modelTurn.parts[0].inlineData.data;
              const binaryString = atob(base64Audio);
              const bytes = new Uint8Array(binaryString.length);
              for (let i = 0; i < binaryString.length; i++) {
                bytes[i] = binaryString.charCodeAt(i);
              }
              const pcmData = new Int16Array(bytes.buffer);
              audioQueue.current.push(pcmData);
              if (!isPlaying.current) {
                playNextInQueue();
              }
            }
            if (message.serverContent?.interrupted) {
              audioQueue.current = [];
              isPlaying.current = false;
            }
          },
          onclose: () => {
            setIsActive(false);
            onClose();
          },
          onerror: (e) => {
            console.error("Live API Error:", e);
            onClose();
          }
        }
      });
      sessionRef.current = session;
    } catch (error) {
      console.error("Failed to connect to Live API:", error);
      onClose();
    }
  };

  const setupAudioInput = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      
      audioContextRef.current = new AudioContext({ sampleRate: 16000 });
      const source = audioContextRef.current.createMediaStreamSource(stream);
      const processor = audioContextRef.current.createScriptProcessor(4096, 1, 1);
      
      processor.onaudioprocess = (e) => {
        if (isMuted || !sessionRef.current) return;
        
        const inputData = e.inputBuffer.getChannelData(0);
        const pcmData = new Int16Array(inputData.length);
        for (let i = 0; i < inputData.length; i++) {
          pcmData[i] = Math.max(-1, Math.min(1, inputData[i])) * 0x7FFF;
        }
        
        const base64Data = btoa(String.fromCharCode(...new Uint8Array(pcmData.buffer)));
        sessionRef.current.sendRealtimeInput({
          media: { data: base64Data, mimeType: 'audio/pcm;rate=16000' }
        });
      };
      
      source.connect(processor);
      processor.connect(audioContextRef.current.destination);
      processorRef.current = processor;
    } catch (error) {
      console.error("Audio input setup failed:", error);
    }
  };

  const playNextInQueue = async () => {
    if (audioQueue.current.length === 0) {
      isPlaying.current = false;
      setStatus('listening');
      return;
    }

    isPlaying.current = true;
    setStatus('speaking');
    const pcmData = audioQueue.current.shift()!;
    
    if (!audioContextRef.current) return;
    
    const buffer = audioContextRef.current.createBuffer(1, pcmData.length, 24000);
    const channelData = buffer.getChannelData(0);
    for (let i = 0; i < pcmData.length; i++) {
      channelData[i] = pcmData[i] / 0x7FFF;
    }
    
    const source = audioContextRef.current.createBufferSource();
    source.buffer = buffer;
    source.connect(audioContextRef.current.destination);
    source.onended = () => playNextInQueue();
    source.start();
  };

  const stopSession = () => {
    streamRef.current?.getTracks().forEach(track => track.stop());
    processorRef.current?.disconnect();
    audioContextRef.current?.close();
    sessionRef.current?.close();
  };

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-2xl"
    >
      <div className="relative w-full max-w-sm p-10 glass rounded-[48px] shadow-[0_40px_80px_rgba(0,0,0,0.6)] flex flex-col items-center">
        <button 
          onClick={onClose}
          className="absolute top-6 right-6 p-2.5 bg-white/5 hover:bg-white/10 rounded-full transition-all active:scale-90"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="mb-14 text-center">
          <h2 className="text-[24px] font-black tracking-tight mb-2">Голос Lualaba</h2>
          <div className="flex items-center justify-center gap-2">
            <div className={cn(
              "w-2 h-2 rounded-full",
              status === 'listening' ? "bg-emerald-500 animate-pulse" : "bg-blue-500"
            )} />
            <p className="text-[14px] font-bold text-white/40 uppercase tracking-widest">
              {status === 'connecting' ? 'Подключение' : status === 'listening' ? 'Слушаю' : 'Говорю'}
            </p>
          </div>
        </div>

        <div className="relative mb-16">
          <motion.div 
            animate={{ 
              scale: status === 'speaking' ? [1, 1.4, 1] : status === 'listening' ? [1, 1.1, 1] : 1,
              opacity: status === 'speaking' ? [0.3, 0.6, 0.3] : 0.2
            }}
            transition={{ repeat: Infinity, duration: 2, ease: "easeInOut" }}
            className="absolute inset-0 bg-emerald-500 rounded-full blur-[60px]"
          />
          <div className={cn(
            "relative w-40 h-40 rounded-full flex items-center justify-center shadow-2xl transition-all duration-500",
            status === 'speaking' ? "bg-emerald-500 scale-110" : "bg-white/5"
          )}>
            {status === 'speaking' ? (
              <Volume2 className="w-16 h-16 text-white" />
            ) : (
              <Mic className={cn("w-16 h-16 transition-colors", status === 'listening' ? "text-emerald-400" : "text-white/20")} />
            )}
          </div>
        </div>

        <div className="flex gap-6">
          <button 
            onClick={() => setIsMuted(!isMuted)}
            className={cn(
              "w-16 h-16 rounded-full flex items-center justify-center transition-all active:scale-90 shadow-lg",
              isMuted ? "bg-red-500 text-white" : "bg-white/10 text-white hover:bg-white/20"
            )}
          >
            {isMuted ? <MicOff className="w-7 h-7" /> : <Mic className="w-7 h-7" />}
          </button>
          <button 
            onClick={onClose}
            className="w-16 h-16 bg-white text-black rounded-full flex items-center justify-center hover:bg-white/90 transition-all active:scale-90 shadow-lg"
          >
            <X className="w-7 h-7" />
          </button>
        </div>
      </div>
    </motion.div>
  );
}

import { cn } from '../utils';
