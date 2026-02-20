import React, { useState, useEffect, useRef } from 'react';
import Editor from '@monaco-editor/react';
import { Play, Code, Eye, Terminal, Maximize2, Minimize2, X, Download, Copy, Check, ChevronDown, ChevronUp, File, Folder, Plus, Trash2, Smartphone, MessageSquare, Send } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '../utils';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import Markdown from 'react-markdown';

interface CodeWorkspaceProps {
  files: Record<string, { content: string, language: string }>;
  activeFile: string;
  onFileChange: (fileName: string, content: string) => void;
  onFileSelect: (fileName: string) => void;
  onClose: () => void;
  onMinimize: () => void;
  isMinimized: boolean;
  isStreaming?: boolean;
  onChat: (message: string) => void;
  chatHistory: { role: string, content: string }[];
}

export function CodeWorkspace({ files, activeFile, onFileChange, onFileSelect, onClose, onMinimize, isMinimized, isStreaming, onChat, chatHistory }: CodeWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<'editor' | 'preview'>('editor');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showExplorer, setShowExplorer] = useState(false);
  const [showChat, setShowChat] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  const currentFile = files[activeFile] || { content: '', language: 'plaintext' };

  useEffect(() => {
    if (activeTab === 'preview') {
      updatePreview();
    }
  }, [files, activeTab]);

  useEffect(() => {
    if (showChat) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatHistory, showChat]);

  const updatePreview = () => {
    if (iframeRef.current) {
      const doc = iframeRef.current.contentDocument;
      if (doc) {
        doc.open();
        
        // Find main entry point (index.html)
        const htmlFile = files['index.html'] || Object.values(files).find(f => f.language === 'html');
        
        if (htmlFile) {
          let content = htmlFile.content;
          
          // Inject CSS
          const cssMatches = content.match(/<link[^>]+href=["']([^"']+)["'][^>]*>/g);
          if (cssMatches) {
            cssMatches.forEach(match => {
              const hrefMatch = match.match(/href=["']([^"']+)["']/);
              if (hrefMatch && files[hrefMatch[1]]) {
                content = content.replace(match, `<style>${files[hrefMatch[1]].content}</style>`);
              }
            });
          }
          
          // Inject JS
          const jsMatches = content.match(/<script[^>]+src=["']([^"']+)["'][^>]*><\/script>/g);
          if (jsMatches) {
            jsMatches.forEach(match => {
              const srcMatch = match.match(/src=["']([^"']+)["']/);
              if (srcMatch && files[srcMatch[1]]) {
                content = content.replace(match, `<script>${files[srcMatch[1]].content}</script>`);
              }
            });
          }
          
          doc.write(content);
        } else {
           // Fallback for single JS file or other
           if (currentFile.language === 'javascript') {
             doc.write(`<html><body><div id="app"></div><script>${currentFile.content}</script></body></html>`);
           } else {
             doc.write(currentFile.content);
           }
        }
        doc.close();
      }
    }
  };

  const handleRun = () => {
    setActiveTab('preview');
    updatePreview();
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(currentFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadZip = async () => {
    const zip = new JSZip();
    Object.entries(files).forEach(([name, file]) => {
      zip.file(name, file.content);
    });
    const content = await zip.generateAsync({ type: 'blob' });
    saveAs(content, 'project.zip');
  };

  const handleExportAPK = () => {
    alert("APK export requires a cloud build service. Downloading ZIP project instead (compatible with Android Studio).");
    handleDownloadZip();
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    onChat(chatInput);
    setChatInput('');
  };

  return (
    <motion.div 
      initial={{ y: "100%" }}
      animate={{ y: isMinimized ? "100%" : 0 }}
      exit={{ y: "100%" }}
      transition={{ type: "spring", damping: 25, stiffness: 200 }}
      className={cn(
        "fixed inset-0 z-50 bg-[#0a0a0a] flex flex-col md:rounded-t-3xl overflow-hidden shadow-2xl border-t border-white/10",
        !isFullscreen && "md:m-4 md:rounded-3xl md:border md:border-white/10"
      )}
    >
      {/* Header */}
      <div className="h-14 border-b border-white/5 flex items-center justify-between px-4 bg-[#1c1c1e] shrink-0">
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-3 h-3 rounded-full bg-red-500/80" />
            <div className="w-3 h-3 rounded-full bg-yellow-500/80" />
            <div className="w-3 h-3 rounded-full bg-green-500/80" />
          </div>
          <div className="h-6 w-[1px] bg-white/10 shrink-0 hidden sm:block" />
          <button 
            onClick={() => setShowExplorer(!showExplorer)}
            className={cn(
              "text-sm font-mono flex items-center gap-2 truncate transition-colors px-2 py-1 rounded-lg",
              showExplorer ? "bg-white/10 text-white" : "text-white/60 hover:text-white"
            )}
          >
            <Folder className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">{activeFile}</span>
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex bg-black/20 p-1 rounded-lg">
            <button 
              onClick={() => setActiveTab('editor')}
              className={cn(
                "px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5",
                activeTab === 'editor' ? "bg-white/10 text-white shadow-sm" : "text-white/40 hover:text-white/60"
              )}
            >
              <Code className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Code</span>
            </button>
            <button 
              onClick={handleRun}
              className={cn(
                "px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5",
                activeTab === 'preview' ? "bg-emerald-500/20 text-emerald-400 shadow-sm" : "text-white/40 hover:text-white/60"
              )}
            >
              <Eye className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Preview</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0 ml-2">
          <button 
            onClick={() => setShowChat(!showChat)}
            className={cn(
              "p-2 rounded-lg transition-colors hidden sm:block",
              showChat ? "bg-white/10 text-white" : "text-white/40 hover:text-white"
            )}
            title="Toggle Chat"
          >
            <MessageSquare className="w-4 h-4" />
          </button>
          <button onClick={handleExportAPK} className="p-2 hover:bg-white/10 rounded-lg text-white/40 transition-colors hidden sm:block" title="Export APK">
            <Smartphone className="w-4 h-4" />
          </button>
          <button onClick={handleDownloadZip} className="p-2 hover:bg-white/10 rounded-lg text-white/40 transition-colors hidden sm:block" title="Download ZIP">
            <Download className="w-4 h-4" />
          </button>
          <button onClick={onMinimize} className="p-2 hover:bg-white/10 rounded-lg text-white/40 hover:text-white transition-colors">
            <ChevronDown className="w-5 h-5" />
          </button>
          <button onClick={onClose} className="p-2 hover:bg-red-500/20 text-white/40 hover:text-red-400 rounded-lg transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 flex relative bg-[#0d0d0d] overflow-hidden">
        {/* File Explorer */}
        <AnimatePresence>
          {showExplorer && (
            <motion.div 
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 200, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              className="border-r border-white/5 bg-[#151517] flex flex-col shrink-0"
            >
              <div className="p-3 text-[10px] font-bold text-white/40 uppercase tracking-widest flex items-center justify-between">
                <span>Files</span>
                <button className="hover:text-white transition-colors"><Plus className="w-3 h-3" /></button>
              </div>
              <div className="flex-1 overflow-y-auto">
                {Object.keys(files).map(fileName => (
                  <button
                    key={fileName}
                    onClick={() => onFileSelect(fileName)}
                    className={cn(
                      "w-full flex items-center gap-2 px-4 py-2 text-sm transition-colors",
                      activeFile === fileName ? "bg-white/10 text-white" : "text-white/60 hover:text-white/80"
                    )}
                  >
                    <File className="w-3.5 h-3.5" />
                    <span className="truncate">{fileName}</span>
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Editor/Preview Area */}
        <div className="flex-1 relative min-w-0">
          <div className={cn("absolute inset-0 transition-opacity duration-300", activeTab === 'editor' ? "opacity-100 z-10" : "opacity-0 z-0 pointer-events-none")}>
            <Editor
              height="100%"
              defaultLanguage={currentFile.language}
              language={currentFile.language}
              value={currentFile.content}
              onChange={(val) => onFileChange(activeFile, val || '')}
              theme="vs-dark"
              options={{
                minimap: { enabled: false },
                fontSize: 14,
                fontFamily: "'JetBrains Mono', monospace",
                padding: { top: 20 },
                scrollBeyondLastLine: false,
                smoothScrolling: true,
                cursorBlinking: "smooth",
                cursorSmoothCaretAnimation: "on",
                formatOnPaste: true,
                formatOnType: true,
                wordWrap: 'on',
              }}
            />
          </div>

          <div className={cn("absolute inset-0 bg-white transition-opacity duration-300", activeTab === 'preview' ? "opacity-100 z-10" : "opacity-0 z-0 pointer-events-none")}>
            <iframe 
              ref={iframeRef}
              className="w-full h-full border-none bg-white"
              title="Preview"
              sandbox="allow-scripts allow-same-origin"
            />
          </div>
        </div>

        {/* Chat Sidebar */}
        <AnimatePresence>
          {showChat && (
            <motion.div 
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 300, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              className="border-l border-white/5 bg-[#151517] flex flex-col shrink-0"
            >
              <div className="p-3 border-b border-white/5 text-[10px] font-bold text-white/40 uppercase tracking-widest">
                AI Assistant
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {chatHistory.map((msg, i) => (
                  <div key={i} className={cn("flex flex-col gap-1", msg.role === 'user' ? "items-end" : "items-start")}>
                    <div className={cn(
                      "px-3 py-2 rounded-xl text-xs max-w-[90%]",
                      msg.role === 'user' ? "bg-emerald-500 text-white" : "bg-white/10 text-white/80"
                    )}>
                      <Markdown>{msg.content}</Markdown>
                    </div>
                  </div>
                ))}
                <div ref={chatEndRef} />
              </div>
              <form onSubmit={handleChatSubmit} className="p-3 border-t border-white/5 flex gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask AI..."
                  className="flex-1 bg-black/20 border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500/50"
                />
                <button type="submit" className="p-2 bg-emerald-500 rounded-lg text-white hover:bg-emerald-600 transition-colors">
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Status Bar */}
      <div className="h-8 bg-[#1c1c1e] border-t border-white/5 flex items-center justify-between px-4 text-[10px] text-white/30 font-mono shrink-0">
        <div className="flex items-center gap-4">
          <span className="hidden sm:inline">Ln {currentFile.content.split('\n').length}, Col 1</span>
          <span className="hidden sm:inline">UTF-8</span>
          <span>{currentFile.language.toUpperCase()}</span>
        </div>
        <div className="flex items-center gap-2">
          {isStreaming && (
            <span className="flex items-center gap-1.5 text-emerald-400 animate-pulse">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              Generating...
            </span>
          )}
          <span className="hidden sm:inline">Lualaba Ai Builder v1.0</span>
        </div>
      </div>
    </motion.div>
  );
}
