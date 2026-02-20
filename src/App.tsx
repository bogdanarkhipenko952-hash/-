import React, { useState, useRef, useEffect } from 'react';
import { 
  ArrowUp, 
  Image as ImageIcon, 
  Mic, 
  Search, 
  Plus, 
  MessageSquare, 
  Settings, 
  User as UserIcon, 
  Sparkles,
  Globe,
  Loader2,
  ChevronRight,
  Menu,
  X,
  LogOut,
  LogIn,
  RefreshCw,
  Code
} from 'lucide-react';
import Markdown from 'react-markdown';
import { motion, AnimatePresence } from 'motion/react';
import { 
  generateChatResponse, 
  generateChatResponseStream,
  generateImage, 
  searchWeb, 
  Message 
} from './services/gemini';
import { VoiceInterface } from './components/VoiceInterface';
import { CodeWorkspace } from './components/CodeWorkspace';
import { AuthModal } from './components/AuthModal';
import { cn } from './utils';

export default function App() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [user, setUser] = useState<any>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(window.innerWidth > 768);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [pullDistance, setPullDistance] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const [showVoice, setShowVoice] = useState(false);
  const [mode, setMode] = useState<'chat' | 'image' | 'search' | 'code'>('chat');
  const [files, setFiles] = useState<Record<string, { content: string, language: string }>>({
    'index.html': { 
      content: `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Matrix Rain</title>
    <style>
        body { margin: 0; overflow: hidden; background: black; }
        canvas { display: block; }
    </style>
</head>
<body>
    <canvas id="canvas"></canvas>
    <script src="script.js"></script>
</body>
</html>`, 
      language: 'html' 
    },
    'script.js': { 
      content: `const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

const katakana = 'アァカサタナハマヤャラワガザダバパイィキシチニヒミリヰギジヂビピウゥクスツヌフムユュルグズブヅプエェケセテネヘメレヱゲゼデベペオォコソトノホモヨョロヲゴゾドボポヴッン';
const latin = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const nums = '0123456789';
const alphabet = katakana + latin + nums;

const fontSize = 16;
const columns = canvas.width / fontSize;

const rainDrops = [];

for (let x = 0; x < columns; x++) {
    rainDrops[x] = 1;
}

const draw = () => {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#0F0';
    ctx.font = fontSize + 'px monospace';

    for (let i = 0; i < rainDrops.length; i++) {
        const text = alphabet.charAt(Math.floor(Math.random() * alphabet.length));
        ctx.fillText(text, i * fontSize, rainDrops[i] * fontSize);

        if (rainDrops[i] * fontSize > canvas.height && Math.random() > 0.975) {
            rainDrops[i] = 0;
        }
        rainDrops[i]++;
    }
};

setInterval(draw, 30);

window.addEventListener('resize', () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
});`, 
      language: 'javascript' 
    },
    'style.css': { content: '/* Styles are in index.html for this demo */', language: 'css' }
  });
  const [activeFile, setActiveFile] = useState('script.js');
  const [showCodeWorkspace, setShowCodeWorkspace] = useState(false);
  const [isCodeMinimized, setIsCodeMinimized] = useState(false);
  const [isStreamingCode, setIsStreamingCode] = useState(false);
  const [thinkingMode, setThinkingMode] = useState<'fast' | 'deep'>('fast');
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [workspaceChatHistory, setWorkspaceChatHistory] = useState<{ role: string, content: string }[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      // Decode token to get user info (simplified for demo)
      try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        setUser({ id: payload.id, name: payload.username, email: payload.username });
      } catch (e) {
        console.error("Invalid token", e);
        localStorage.removeItem('token');
      }
    }

    const handleResize = () => {
      if (window.innerWidth <= 768) {
        setIsSidebarOpen(false);
      } else {
        setIsSidebarOpen(true);
      }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const handleLogin = async () => {
    setShowAuthModal(true);
  };

  const handleLogout = async () => {
    localStorage.removeItem('token');
    setUser(null);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (containerRef.current?.scrollTop === 0) {
      const touch = e.touches[0];
      (containerRef.current as any).startY = touch.pageY;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (containerRef.current?.scrollTop === 0 && (containerRef.current as any).startY) {
      const touch = e.touches[0];
      const distance = touch.pageY - (containerRef.current as any).startY;
      if (distance > 0) {
        setPullDistance(Math.min(distance / 2, 80));
        if (distance > 150) setIsRefreshing(true);
      }
    }
  };

  const handleTouchEnd = () => {
    if (isRefreshing) {
      setTimeout(() => {
        setIsRefreshing(false);
        setPullDistance(0);
        window.location.reload();
      }, 1000);
    } else {
      setPullDistance(0);
    }
    (containerRef.current as any).startY = null;
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const [hasApiKey, setHasApiKey] = useState(false);

  useEffect(() => {
    const checkKey = async () => {
      if (window.aistudio) {
        const selected = await window.aistudio.hasSelectedApiKey();
        setHasApiKey(selected);
      }
    };
    checkKey();
  }, []);

  const handleOpenKeyDialog = async () => {
    if (window.aistudio) {
      await window.aistudio.openSelectKey();
      setHasApiKey(true);
    }
  };

  const handleSubmit = async (e?: React.FormEvent, customInput?: string) => {
    e?.preventDefault();
    const textToProcess = customInput || input;
    if (!textToProcess.trim() || isLoading) return;

    if ((mode === 'image' || showVoice) && !hasApiKey) {
      handleOpenKeyDialog();
      return;
    }

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: textToProcess,
      type: mode === 'image' ? 'image' : mode === 'search' ? 'search' : 'text'
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    if (mode === 'code') {
      setShowCodeWorkspace(true);
      setIsCodeMinimized(false);
      setIsStreamingCode(true);
      
      try {
        const history = messages.map(m => ({
          role: m.role,
          parts: [{ text: m.content }]
        }));
        
        const prompt = thinkingMode === 'deep' 
          ? `You are an expert software architect. Think deeply and carefully about the user's request: "${textToProcess}".
             Create a complete, multi-file solution. Output the code for each file clearly.
             Use the format:
             ### FILENAME: filename.ext
             \`\`\`language
             code content
             \`\`\`
             Create index.html, script.js, and style.css if applicable. Ensure they are linked correctly.`
          : `You are a fast coding assistant. Quickly generate code for: "${textToProcess}".
             Output the code for each file.
             Use the format:
             ### FILENAME: filename.ext
             \`\`\`language
             code content
             \`\`\``;

        const stream = await generateChatResponseStream(prompt, history);

        let fullResponse = '';
        let currentFile = '';
        
        for await (const chunk of stream) {
          const text = chunk.text || '';
          fullResponse += text;
          
          // Parse files from response
          const fileMatches = fullResponse.split('### FILENAME: ');
          if (fileMatches.length > 1) {
            const newFiles = { ...files };
            
            for (let i = 1; i < fileMatches.length; i++) {
              const fileBlock = fileMatches[i];
              const fileNameMatch = fileBlock.match(/^([^\n]+)/);
              if (fileNameMatch) {
                const fileName = fileNameMatch[1].trim();
                const codeMatch = fileBlock.match(/```[\w]*\n([\s\S]*?)(```|$)/);
                
                if (codeMatch) {
                  const content = codeMatch[1];
                  const ext = fileName.split('.').pop();
                  const lang = ext === 'js' ? 'javascript' : ext === 'html' ? 'html' : ext === 'css' ? 'css' : 'plaintext';
                  
                  newFiles[fileName] = { content, language: lang };
                  if (i === fileMatches.length - 1) {
                    currentFile = fileName;
                  }
                }
              }
            }
            setFiles(newFiles);
            if (currentFile && !activeFile) setActiveFile(currentFile);
          }
        }
        
        const assistantMessage: Message = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: "Code generated in workspace.",
          type: 'text'
        };
        setMessages(prev => [...prev, assistantMessage]);

      } catch (error: any) {
        console.error("Code generation error:", error);
      } finally {
        setIsStreamingCode(false);
        setIsLoading(false);
      }
      return;
    }

    try {
      let response;
      if (mode === 'image') {
        const imageUrl = await generateImage(input);
        const assistantMessage: Message = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: `Сгенерировано изображение по запросу: "${input}"`,
          type: 'image',
          imageUrl
        };
        setMessages(prev => [...prev, assistantMessage]);
      } else if (mode === 'search') {
        response = await searchWeb(input);
        const assistantMessage: Message = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: response.text || "Результатов не найдено.",
          type: 'search',
          groundingMetadata: response.candidates?.[0]?.groundingMetadata
        };
        setMessages(prev => [...prev, assistantMessage]);
      } else {
        const history = messages.map(m => ({
          role: m.role,
          parts: [{ text: m.content }]
        }));
        response = await generateChatResponse(input, history);
        const assistantMessage: Message = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: response.text || "Извините, я не смог сгенерировать ответ.",
          type: 'text'
        };
        setMessages(prev => [...prev, assistantMessage]);
      }
    } catch (error: any) {
      console.error("Error generating response:", error);
      
      if (error.message?.includes("403") || error.message?.includes("PERMISSION_DENIED")) {
        setMessages(prev => [...prev, {
          id: Date.now().toString(),
          role: 'assistant',
          content: "Похоже, у меня нет доступа к этой функции с текущим API ключом. Пожалуйста, выберите платный API ключ в настройках (кнопка сверху или в меню), чтобы продолжить."
        }]);
        handleOpenKeyDialog();
      } else {
        setMessages(prev => [...prev, {
          id: Date.now().toString(),
          role: 'assistant',
          content: "Извините, что-то пошло не так. Пожалуйста, попробуйте еще раз."
        }]);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const startNewChat = () => {
    setMessages([]);
    setMode('chat');
  };

  const handleWorkspaceChat = async (message: string) => {
    const newHistory = [...workspaceChatHistory, { role: 'user', content: message }];
    setWorkspaceChatHistory(newHistory);
    
    try {
      // Create context from current files
      const fileContext = Object.entries(files)
        .map(([name, file]) => `File: ${name}\n\`\`\`${file.language}\n${file.content}\n\`\`\``)
        .join('\n\n');
      
      const prompt = `Context:\n${fileContext}\n\nUser: ${message}\n\nAnswer the user's question about the code. If you suggest changes, provide the code snippet.`;
      
      const response = await generateChatResponse(prompt, workspaceChatHistory.map(m => ({ role: m.role, parts: [{ text: m.content }] })));
      
      setWorkspaceChatHistory(prev => [...prev, { role: 'assistant', content: response.text || "I couldn't generate a response." }]);
    } catch (error) {
      console.error("Workspace chat error:", error);
      setWorkspaceChatHistory(prev => [...prev, { role: 'assistant', content: "Error generating response." }]);
    }
  };

  return (
    <div className="flex h-screen bg-black text-[#f5f5f7] overflow-hidden font-sans">
      <AuthModal 
        isOpen={showAuthModal} 
        onClose={() => setShowAuthModal(false)}
        onLogin={(token, userData) => {
          localStorage.setItem('token', token);
          setUser(userData);
        }}
      />
      {/* Sidebar Overlay for Mobile */}
      <AnimatePresence>
        {isSidebarOpen && window.innerWidth <= 768 && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 bg-black/40 z-40 backdrop-blur-md"
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <AnimatePresence mode="wait">
        {isSidebarOpen && (
          <motion.div 
            initial={{ x: -300 }}
            animate={{ x: 0 }}
            exit={{ x: -300 }}
            className={cn(
              "bg-[#0a0a0a] flex flex-col border-r border-white/5 z-50 shadow-2xl",
              window.innerWidth <= 768 ? "fixed inset-y-0 left-0 w-[280px]" : "w-[280px]"
            )}
          >
            <div className="p-6">
              <div className="flex items-center gap-3 mb-8 px-2">
                <div className="w-10 h-10 bg-emerald-500 rounded-xl flex items-center justify-center shadow-lg shadow-emerald-500/20">
                  <Sparkles className="w-6 h-6 text-white" />
                </div>
                <span className="text-xl font-black tracking-tighter">Lualaba Ai</span>
              </div>

              <button 
                onClick={() => {
                  startNewChat();
                  if (window.innerWidth <= 768) setIsSidebarOpen(false);
                }}
                className="w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/5 transition-all text-sm font-bold group"
              >
                <Plus className="w-4 h-4 text-emerald-400 group-hover:scale-110 transition-transform" />
                Новый чат
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 space-y-1 custom-scrollbar">
              <div className="text-[10px] font-black text-white/20 px-4 mt-2 mb-4 uppercase tracking-[0.2em]">
                История чатов
              </div>
              {messages.length > 0 && (
                <div className="flex items-center gap-3 px-4 py-3.5 rounded-2xl bg-emerald-500/10 text-emerald-400 text-[14px] cursor-pointer border border-emerald-500/20">
                  <MessageSquare className="w-4 h-4" />
                  <span className="truncate flex-1 font-bold">Текущий диалог</span>
                </div>
              )}
              <div className="flex items-center gap-3 px-4 py-3.5 rounded-2xl hover:bg-white/5 text-white/40 text-[14px] cursor-pointer transition-colors">
                <MessageSquare className="w-4 h-4" />
                <span className="truncate flex-1 font-medium">Предыдущий чат...</span>
              </div>
            </div>

            <div className="p-6 space-y-3">
              {user ? (
                <div className="flex items-center gap-3 p-3 rounded-2xl bg-white/5 border border-white/5">
                  <img src={user.picture} alt={user.name} className="w-10 h-10 rounded-full border border-white/10 shadow-xl" />
                  <div className="flex-1 min-w-0">
                    <p className="text-[14px] font-bold truncate">{user.name}</p>
                    <p className="text-[10px] text-white/30 truncate uppercase tracking-wider">{user.email}</p>
                  </div>
                  <button onClick={handleLogout} className="p-2 hover:bg-red-500/10 rounded-xl text-white/20 hover:text-red-400 transition-all">
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <button 
                  onClick={handleLogin}
                  className="w-full flex items-center justify-center gap-2 px-4 py-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-600 text-white hover:opacity-90 transition-all text-sm font-black shadow-xl shadow-emerald-500/20"
                >
                  <LogIn className="w-4 h-4" />
                  Войти через Google
                </button>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl bg-white/5 hover:bg-white/10 transition-all border border-white/5">
                  <Settings className="w-5 h-5 text-white/40" />
                  <span className="text-[10px] font-bold uppercase tracking-widest text-white/40">Опции</span>
                </button>
                <button className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl bg-white/5 hover:bg-white/10 transition-all border border-white/5">
                  <UserIcon className="w-5 h-5 text-white/40" />
                  <span className="text-[10px] font-bold uppercase tracking-widest text-white/40">Профиль</span>
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      <div className="flex-1 flex flex-col relative bg-black">
        {/* Header */}
        <header className="h-16 flex items-center justify-between px-6 z-30 glass-dark sticky top-0">
          <button 
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            className="p-2.5 hover:bg-white/10 rounded-xl transition-all active:scale-95"
          >
            <Menu className="w-5 h-5" />
          </button>
          
          <div className="flex flex-col items-center">
            <div className="flex items-center gap-1.5">
              <span className="text-[17px] font-bold tracking-tight">Lualaba Ai</span>
              <span className="text-[10px] bg-emerald-500 text-white px-1.5 py-0.5 rounded-full font-black uppercase tracking-widest">Pro</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-[10px] text-white/40 font-bold uppercase tracking-widest">Online</span>
            </div>
          </div>

          <button 
            onClick={handleOpenKeyDialog}
            className={cn(
              "p-2.5 rounded-xl transition-all flex items-center gap-2 active:scale-95",
              hasApiKey ? "text-emerald-400 bg-emerald-400/10" : "text-white/40 bg-white/5"
            )}
          >
            <Settings className="w-5 h-5" />
            <span className="text-[12px] font-bold hidden sm:inline uppercase tracking-widest">{hasApiKey ? "Active" : "Key"}</span>
          </button>
        </header>

        {/* Messages Area */}
        <div 
          ref={containerRef}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className="flex-1 overflow-y-auto ios-scroll pb-32 relative"
        >
          {/* Custom Pull to Refresh */}
          <div 
            className="absolute top-0 left-0 right-0 flex items-center justify-center pointer-events-none"
            style={{ height: pullDistance, opacity: pullDistance / 80 }}
          >
            <RefreshCw className={cn("w-6 h-6 text-emerald-400", isRefreshing && "animate-spin")} />
          </div>

          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center p-6 text-center">
              <motion.div 
                initial={{ scale: 0.9, opacity: 0, y: 20 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                transition={{ type: "spring", damping: 20 }}
                className="mb-12"
              >
                <h1 className="text-3xl sm:text-4xl font-black mb-3 tracking-tighter">
                  {user ? `Здравствуйте, ${user.name.split(' ')[0]}!` : 'Здравствуйте!'}
                </h1>
                <p className="text-white/40 max-w-sm mx-auto text-[16px] font-semibold leading-tight uppercase tracking-widest">
                  Что будем сегодня делать?
                </p>
              </motion.div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto py-10 px-6 space-y-10">
              {messages.map((msg) => (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  key={msg.id}
                  className={cn(
                    "flex gap-4",
                    msg.role === 'user' ? "flex-row-reverse" : "flex-row"
                  )}
                >
                  <div className={cn(
                    "w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 mt-1 shadow-md overflow-hidden",
                    msg.role === 'assistant' ? "bg-emerald-500" : "bg-blue-600"
                  )}>
                    {msg.role === 'assistant' ? (
                      <Sparkles className="w-5 h-5 text-white" />
                    ) : user?.picture ? (
                      <img src={user.picture} alt={user.name} className="w-full h-full object-cover" />
                    ) : (
                      <UserIcon className="w-5 h-5 text-white" />
                    )}
                  </div>
                  
                  <div className={cn(
                    "max-w-[85%] rounded-[22px] px-5 py-3.5 shadow-sm",
                    msg.role === 'user' 
                      ? "bg-blue-600 text-white rounded-tr-none" 
                      : "bg-[#1c1c1e] text-white/90 rounded-tl-none border border-white/5"
                  )}>
                    {msg.type === 'image' && msg.imageUrl ? (
                      <div className="space-y-4">
                        <img 
                          src={msg.imageUrl} 
                          alt="Generated" 
                          className="rounded-2xl w-full h-auto border border-white/10 shadow-2xl"
                          referrerPolicy="no-referrer"
                        />
                        <p className="text-[13px] text-white/50 font-medium italic">{msg.content}</p>
                      </div>
                    ) : (
                      <div className="markdown-body">
                        <Markdown>{msg.content}</Markdown>
                      </div>
                    )}

                    {msg.groundingMetadata?.searchEntryPoint && (
                      <div className="mt-5 pt-5 border-t border-white/10">
                        <div className="flex items-center gap-2 text-[11px] font-bold text-white/30 mb-3 uppercase tracking-widest">
                          <Search className="w-3.5 h-3.5" />
                          Источники
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {msg.groundingMetadata.groundingChunks?.map((chunk: any, i: number) => (
                            chunk.web && (
                              <a 
                                key={i}
                                href={chunk.web.uri}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[11px] bg-white/5 hover:bg-white/10 px-3 py-1.5 rounded-full transition-all border border-white/5 font-medium"
                              >
                                {chunk.web.title || "Источник"}
                              </a>
                            )
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              ))}
              {isLoading && (
                <div className="flex gap-4">
                  <div className="w-9 h-9 rounded-full bg-emerald-500 flex items-center justify-center flex-shrink-0 animate-pulse shadow-lg">
                    <Sparkles className="w-5 h-5 text-white" />
                  </div>
                  <div className="flex items-center gap-3 bg-[#1c1c1e] px-5 py-3 rounded-[22px] rounded-tl-none border border-white/5">
                    <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
                    <span className="text-[14px] font-bold text-white/40 uppercase tracking-widest">Чад думает...</span>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Floating Island Input */}
        <div className="fixed bottom-0 left-0 right-0 px-4 pb-[safe-area-inset-bottom] mb-6 z-40 pointer-events-none">
          <div className="max-w-3xl mx-auto pointer-events-auto">
            <div className="glass rounded-[32px] p-1.5 shadow-[0_20px_50px_rgba(0,0,0,0.5)] border border-white/10">
              <div className="flex gap-1 mb-1.5 px-2 overflow-x-auto no-scrollbar">
                {[
                  { id: 'chat', icon: <MessageSquare className="w-3.5 h-3.5" />, label: 'Чат' },
                  { id: 'image', icon: <ImageIcon className="w-3.5 h-3.5" />, label: 'Фото' },
                  { id: 'search', icon: <Globe className="w-3.5 h-3.5" />, label: 'Поиск' },
                  { id: 'code', icon: <Code className="w-3.5 h-3.5" />, label: 'Код' },
                ].map((m) => (
                  <button
                    key={m.id}
                    onClick={() => {
                      if (m.id === 'code') {
                        setMode('code');
                        setShowCodeWorkspace(true);
                        setIsCodeMinimized(false);
                      } else {
                        setMode(m.id as any);
                      }
                    }}
                    className={cn(
                      "flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[12px] font-bold transition-all active:scale-95 whitespace-nowrap",
                      mode === m.id 
                        ? "bg-white text-black shadow-lg" 
                        : "text-white/40 hover:text-white/60"
                    )}
                  >
                    {m.icon}
                    {m.label}
                  </button>
                ))}
              </div>

              <form 
                onSubmit={handleSubmit}
                className="relative flex items-end gap-1 bg-white/5 rounded-[26px] p-1 border border-white/5 focus-within:border-white/20 transition-all"
              >
                <button 
                  type="button"
                  onClick={() => {
                    if (!hasApiKey) handleOpenKeyDialog();
                    else setShowVoice(true);
                  }}
                  className="p-3 text-white/40 hover:text-emerald-400 transition-all active:scale-90"
                >
                  <Mic className="w-5 h-5" />
                </button>
                
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSubmit();
                    }
                  }}
                  placeholder={
                    mode === 'image' ? "Опишите фото..." :
                    mode === 'search' ? "Что найти?" :
                    mode === 'code' ? "Что запрограммировать?" :
                    "Спросите Lualaba..."
                  }
                  rows={1}
                  className="flex-1 bg-transparent border-none focus:ring-0 outline-none appearance-none resize-none py-3 text-[16px] max-h-40 font-medium placeholder:text-white/20 text-white"
                  style={{ height: 'auto', WebkitAppearance: 'none' }}
                />

                {mode === 'code' && (
                  <button
                    type="button"
                    onClick={() => setThinkingMode(prev => prev === 'fast' ? 'deep' : 'fast')}
                    className={cn(
                      "p-2 rounded-xl transition-all active:scale-95 flex items-center gap-1",
                      thinkingMode === 'deep' ? "bg-purple-500/20 text-purple-400" : "text-white/20 hover:text-white/40"
                    )}
                  >
                    <Sparkles className="w-5 h-5" />
                    {thinkingMode === 'deep' && <span className="text-[10px] font-bold uppercase">Deep</span>}
                  </button>
                )}

                <button 
                  type="submit"
                  disabled={!input.trim() || isLoading}
                  className={cn(
                    "w-12 h-12 rounded-full flex items-center justify-center transition-all active:scale-90 shadow-2xl liquid-glass group",
                    input.trim() && !isLoading 
                      ? "bg-white text-black" 
                      : "bg-white/5 text-white/20"
                  )}
                >
                  {isLoading ? (
                    <Loader2 className="w-6 h-6 animate-spin" />
                  ) : (
                    <ArrowUp className="w-6 h-6 group-hover:-translate-y-1 transition-transform duration-300" />
                  )}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>

      {/* Code Workspace Overlay */}
      <AnimatePresence>
        {showCodeWorkspace && (
          <CodeWorkspace 
            files={files}
            activeFile={activeFile}
            onFileChange={(fileName, content) => setFiles(prev => ({ ...prev, [fileName]: { ...prev[fileName], content } }))}
            onFileSelect={setActiveFile}
            onClose={() => {
              setShowCodeWorkspace(false);
              setIsCodeMinimized(false);
            }}
            onMinimize={() => setIsCodeMinimized(true)}
            isMinimized={isCodeMinimized}
            isStreaming={isStreamingCode}
            onChat={handleWorkspaceChat}
            chatHistory={workspaceChatHistory}
          />
        )}
      </AnimatePresence>

      {/* Minimized Code Pill */}
      <AnimatePresence>
        {isCodeMinimized && showCodeWorkspace && (
          <motion.button
            initial={{ y: 100, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 100, opacity: 0 }}
            onClick={() => setIsCodeMinimized(false)}
            className="fixed bottom-24 right-4 z-50 flex items-center gap-3 px-4 py-3 bg-[#1c1c1e] border border-white/10 rounded-2xl shadow-2xl hover:bg-[#2c2c2e] transition-colors group"
          >
            <div className="relative">
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <div className="absolute inset-0 rounded-full bg-emerald-500 animate-ping opacity-20" />
            </div>
            <div className="flex flex-col items-start">
              <span className="text-[12px] font-bold text-white">Code Running</span>
              <span className="text-[10px] text-white/40 font-mono">Tap to restore</span>
            </div>
            <Code className="w-4 h-4 text-white/40 group-hover:text-white transition-colors" />
          </motion.button>
        )}
      </AnimatePresence>

      {/* Voice Overlay */}
      <AnimatePresence>
        {showVoice && (
          <VoiceInterface onClose={() => setShowVoice(false)} />
        )}
      </AnimatePresence>
    </div>
  );
}

