import React, { useEffect, useRef, useState } from 'react';
import { ChatMessage } from '../types';
import { Send, Bot, User as UserIcon, MessageCircle, X, Sparkles } from 'lucide-react';

interface ChatPopupProps {
  messages: ChatMessage[];
  onSendMessage: (text: string) => void;
  isProcessing: boolean;
  hasNewMessage?: boolean;
}

export const ChatPopup: React.FC<ChatPopupProps> = ({
  messages,
  onSendMessage,
  isProcessing,
  hasNewMessage = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [inputText, setInputText] = useState('');
  const [showBadge, setShowBadge] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const prevMessagesLength = useRef(messages.length);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
    }
  }, [messages, isOpen]);

  // Auto-open and show badge when new agent message arrives
  useEffect(() => {
    if (messages.length > prevMessagesLength.current) {
      const lastMessage = messages[messages.length - 1];
      if (lastMessage.role === 'agent' && !isOpen) {
        setShowBadge(true);
        // Auto-open after a short delay for important messages
        setTimeout(() => setIsOpen(true), 500);
      }
    }
    prevMessagesLength.current = messages.length;
  }, [messages, isOpen]);

  // Clear badge when opened
  useEffect(() => {
    if (isOpen) {
      setShowBadge(false);
    }
  }, [isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (inputText.trim() && !isProcessing) {
      onSendMessage(inputText);
      setInputText('');
    }
  };

  return (
    <div className="fixed bottom-6 right-6 z-50">
      {/* Chat Window */}
      <div
        className={`absolute bottom-16 right-0 w-80 bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden transition-all duration-300 origin-bottom-right ${
          isOpen
            ? 'opacity-100 scale-100 translate-y-0'
            : 'opacity-0 scale-95 translate-y-4 pointer-events-none'
        }`}
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-800 to-slate-700 p-3 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="relative">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-teal-400 to-emerald-600 flex items-center justify-center">
                <Bot className="text-white" size={18} />
              </div>
              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-green-400 border-2 border-slate-800 rounded-full"></span>
            </div>
            <div>
              <h3 className="text-white font-semibold text-sm">Alex</h3>
              <p className="text-slate-400 text-[10px]">Your Guide</p>
            </div>
          </div>
          <button
            onClick={() => setIsOpen(false)}
            className="text-slate-400 hover:text-white transition-colors p-1"
          >
            <X size={18} />
          </button>
        </div>

        {/* Messages Area */}
        <div className="h-64 overflow-y-auto p-3 space-y-3 bg-slate-50">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex w-full ${
                msg.role === 'user' ? 'justify-end' : 'justify-start'
              }`}
            >
              <div
                className={`flex max-w-[85%] ${
                  msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'
                } items-end gap-1.5`}
              >
                {/* Avatar */}
                <div
                  className={`w-6 h-6 rounded-full flex-shrink-0 flex items-center justify-center ${
                    msg.role === 'user'
                      ? 'bg-indigo-100 text-indigo-600'
                      : 'bg-teal-100 text-teal-700'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <UserIcon size={12} />
                  ) : (
                    <Bot size={12} />
                  )}
                </div>

                {/* Bubble */}
                <div
                  className={`p-2.5 rounded-xl text-xs leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-indigo-600 text-white rounded-tr-sm'
                      : 'bg-white text-gray-800 border border-gray-200 rounded-tl-sm shadow-sm'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            </div>
          ))}
          {isProcessing && (
            <div className="flex w-full justify-start">
              <div className="flex items-end gap-1.5">
                <div className="w-6 h-6 rounded-full bg-teal-100 text-teal-700 flex-shrink-0 flex items-center justify-center">
                  <Bot size={12} />
                </div>
                <div className="bg-white p-2.5 rounded-xl rounded-tl-sm border border-gray-200">
                  <div className="flex space-x-1">
                    <div
                      className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce"
                      style={{ animationDelay: '0ms' }}
                    ></div>
                    <div
                      className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce"
                      style={{ animationDelay: '150ms' }}
                    ></div>
                    <div
                      className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce"
                      style={{ animationDelay: '300ms' }}
                    ></div>
                  </div>
                </div>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Area */}
        <div className="p-2.5 bg-white border-t border-gray-100">
          <form onSubmit={handleSubmit} className="relative flex items-center">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Ask Alex anything..."
              className="w-full pl-3 pr-10 py-2 bg-gray-100 border-none rounded-full text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/50 transition-all"
              disabled={isProcessing}
            />
            <button
              type="submit"
              disabled={!inputText.trim() || isProcessing}
              className="absolute right-1.5 p-1.5 bg-teal-600 text-white rounded-full hover:bg-teal-700 disabled:opacity-50 transition-colors"
            >
              <Send size={14} />
            </button>
          </form>
        </div>
      </div>

      {/* Toggle Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`relative w-14 h-14 rounded-full shadow-lg flex items-center justify-center transition-all duration-300 ${
          isOpen
            ? 'bg-slate-700 hover:bg-slate-800'
            : 'bg-gradient-to-br from-teal-500 to-emerald-600 hover:from-teal-600 hover:to-emerald-700'
        }`}
      >
        {isOpen ? (
          <X className="text-white" size={24} />
        ) : (
          <>
            <MessageCircle className="text-white" size={24} />
            {/* Notification Badge */}
            {showBadge && (
              <span className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center animate-bounce">
                !
              </span>
            )}
          </>
        )}
        
        {/* Pulse effect when has suggestions */}
        {!isOpen && showBadge && (
          <span className="absolute inset-0 rounded-full bg-teal-400 animate-ping opacity-30"></span>
        )}
      </button>

      {/* Tooltip when closed */}
      {!isOpen && !showBadge && (
        <div className="absolute bottom-full right-0 mb-2 px-3 py-1.5 bg-slate-800 text-white text-xs rounded-lg whitespace-nowrap opacity-0 hover:opacity-100 transition-opacity pointer-events-none">
          <Sparkles size={12} className="inline mr-1" />
          Alex can help!
          <div className="absolute bottom-0 right-4 translate-y-1/2 rotate-45 w-2 h-2 bg-slate-800"></div>
        </div>
      )}
    </div>
  );
};
