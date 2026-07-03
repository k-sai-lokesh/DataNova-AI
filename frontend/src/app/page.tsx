'use client';

import React, { useState, useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  UploadCloud, CheckCircle, AlertTriangle, Play, Sparkles, 
  TrendingUp, Cpu, Compass, HelpCircle, Layers, BarChart2, 
  ShieldAlert, BrainCircuit, Lightbulb, FileText, RefreshCw, 
  LogOut, ArrowRight, User, Terminal, Check, X, ArrowLeft,
  ChevronRight, Calendar, Download, Send, RefreshCcw
} from 'lucide-react';
import { useDataStore, User as UserType } from '../store/useDataStore';
import { 
  uploadDataset, 
  loadSample, 
  cleanDataset, 
  sendChatMessage, 
  exportReport, 
  getSamples 
} from '../lib/api';

// Dynamically import ECharts with SSR disabled to prevent server-side hydration errors
const ReactECharts = dynamic(() => import('echarts-for-react'), { ssr: false });

export default function Home() {
  const store = useDataStore();
  
  // Local UI state
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [workspaceName, setWorkspaceName] = useState('Global Operations');
  const [errorMsg, setErrorMsg] = useState('');
  
  // Sample datasets list
  const [samples, setSamples] = useState<string[]>(['ecommerce_sales', 'customer_churn']);
  
  // File dragging
  const [isDragActive, setIsDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Cleaning inputs
  const [cleanDups, setCleanDups] = useState(true);
  const [cleanMissing, setCleanMissing] = useState('impute');
  const [cleanOutliers, setCleanOutliers] = useState(true);
  
  // Chat input
  const [chatInput, setChatInput] = useState('');
  const [isChatSending, setIsChatSending] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  
  // Export states
  const [exportFormat, setExportFormat] = useState<'json' | 'excel' | 'markdown'>('excel');
  const [markdownReport, setMarkdownReport] = useState<string | null>(null);

  // Fetch samples on load
  useEffect(() => {
    getSamples()
      .then(res => {
        if (res.samples && res.samples.length > 0) {
          setSamples(res.samples);
        }
      })
      .catch(() => {
        // Fallback to defaults
      });
  }, []);

  // Scroll chat to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [store.chatMessages]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !email.trim()) {
      setErrorMsg('Please enter both name and email.');
      return;
    }
    store.login(username, email, workspaceName);
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setIsDragActive(true);
    } else if (e.type === "dragleave") {
      setIsDragActive(false);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      await processUploadedFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      await processUploadedFile(e.target.files[0]);
    }
  };

  const processUploadedFile = async (file: File) => {
    store.setUploading(true);
    store.setAnalyzing(true);
    setErrorMsg('');
    try {
      const data = await uploadDataset(file);
      store.setDatasetData(data);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to analyze dataset.');
    } finally {
      store.setUploading(false);
      store.setAnalyzing(false);
    }
  };

  const handleLoadSample = async (sampleName: string) => {
    store.setAnalyzing(true);
    setErrorMsg('');
    try {
      const data = await loadSample(sampleName);
      store.setDatasetData(data);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load sample.');
    } finally {
      store.setAnalyzing(false);
    }
  };

  const handleCleanSubmit = async () => {
    if (!store.activeFile) return;
    store.setCleaning(true);
    try {
      const data = await cleanDataset(
        store.activeFile,
        cleanDups,
        cleanMissing,
        cleanOutliers
      );
      store.setDatasetData(data);
    } catch (err: any) {
      setErrorMsg(err.message || 'Cleaning execution failed.');
    } finally {
      store.setCleaning(false);
    }
  };

  const handleChatSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!chatInput.trim() || !store.activeFile) return;
    
    const userMsg = chatInput;
    setChatInput('');
    store.addChatMessage({ sender: 'user', text: userMsg });
    setIsChatSending(true);
    
    try {
      const data = await sendChatMessage(userMsg, store.activeFile);
      store.addChatMessage({
        sender: 'ai',
        text: data.response,
        chart: data.chart_data,
        table: data.table_data
      });
    } catch (err) {
      store.addChatMessage({
        sender: 'ai',
        text: "Sorry, I encountered an issue querying the dataset. Please try rephrasing your question."
      });
    } finally {
      setIsChatSending(false);
    }
  };

  const handleExport = async () => {
    if (!store.activeFile) return;
    try {
      if (exportFormat === 'excel') {
        await exportReport(store.activeFile, 'excel');
      } else {
        const data = await exportReport(store.activeFile, exportFormat);
        if (data.report) {
          setMarkdownReport(data.report);
        } else {
          setMarkdownReport(JSON.stringify(data, null, 2));
        }
      }
    } catch (err) {
      setErrorMsg('Failed to export report.');
    }
  };

  // ECharts Configurations
  const getTrendChartOption = () => {
    if (!store.profile || !store.forecast || store.forecast.error) return {};
    
    const hist = store.forecast.historical || [];
    const fc = store.forecast.forecast || [];
    
    const dates = [...hist.map((x: any) => x.date), ...fc.map((x: any) => x.date)];
    const histVals = hist.map((x: any) => x.value);
    const fcVals = [...hist.map(() => null), ...fc.map((x: any) => x.value)];
    const lowerVals = [...hist.map(() => null), ...fc.map((x: any) => x.lower)];
    const upperVals = [...hist.map(() => null), ...fc.map((x: any) => x.upper)];
    
    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: '#16161f',
        borderColor: '#3f3f46',
        textStyle: { color: '#f5f5f7' }
      },
      legend: {
        data: ['Historical', 'Forecast', 'Confidence Band'],
        textStyle: { color: '#a1a1aa' },
        top: 0
      },
      grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
      xAxis: {
        type: 'category',
        boundaryGap: false,
        data: dates,
        axisLine: { lineStyle: { color: '#3f3f46' } },
        axisLabel: { color: '#a1a1aa' }
      },
      yAxis: {
        type: 'value',
        axisLine: { lineStyle: { color: '#3f3f46' } },
        axisLabel: { color: '#a1a1aa' },
        splitLine: { lineStyle: { color: '#27272a' } }
      },
      series: [
        {
          name: 'Historical',
          type: 'line',
          smooth: true,
          showSymbol: false,
          data: histVals,
          itemStyle: { color: '#3b82f6' },
          lineStyle: { width: 3 }
        },
        {
          name: 'Forecast',
          type: 'line',
          smooth: true,
          showSymbol: true,
          data: fcVals,
          itemStyle: { color: '#a855f7' },
          lineStyle: { width: 3, type: 'dashed' }
        },
        {
          name: 'Confidence Band',
          type: 'line',
          data: upperVals,
          lineStyle: { opacity: 0 },
          stack: 'confidence-band',
          symbol: 'none'
        },
        {
          name: 'Confidence Band',
          type: 'line',
          data: lowerVals,
          lineStyle: { opacity: 0 },
          stack: 'confidence-band',
          areaStyle: { color: 'rgba(168, 85, 247, 0.15)' },
          symbol: 'none'
        }
      ]
    };
  };

  const getCorrelationChartOption = () => {
    if (!store.profile || !store.profile.correlation_matrix) return {};
    
    const matrix = store.profile.correlation_matrix;
    const cols = Object.keys(matrix);
    
    if (cols.length === 0) return {};
    
    const data: any[] = [];
    cols.forEach((c1, i) => {
      cols.forEach((c2, j) => {
        data.push([i, j, matrix[c1][c2]]);
      });
    });
    
    return {
      backgroundColor: 'transparent',
      tooltip: {
        position: 'top',
        backgroundColor: '#16161f',
        borderColor: '#3f3f46',
        textStyle: { color: '#f5f5f7' }
      },
      grid: { height: '70%', top: '10%' },
      xAxis: {
        type: 'category',
        data: cols,
        splitArea: { show: true },
        axisLabel: { color: '#a1a1aa', rotate: 30 }
      },
      yAxis: {
        type: 'category',
        data: cols,
        splitArea: { show: true },
        axisLabel: { color: '#a1a1aa' }
      },
      visualMap: {
        min: -1,
        max: 1,
        calculable: true,
        orient: 'horizontal',
        left: 'center',
        bottom: '0%',
        inRange: {
          color: ['#ef4444', '#18181b', '#10b981']
        },
        textStyle: { color: '#a1a1aa' }
      },
      series: [{
        name: 'Correlation',
        type: 'heatmap',
        data: data,
        label: {
          show: true,
          formatter: (p: any) => p.data[2].toFixed(2)
        },
        emphasis: {
          itemStyle: {
            shadowBlur: 10,
            shadowColor: 'rgba(0, 0, 0, 0.5)'
          }
        }
      }]
    };
  };

  const getFeatureImportanceOption = () => {
    if (!store.diagnostics || !store.diagnostics.feature_importance) return {};
    
    const feat = store.diagnostics.feature_importance;
    
    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' }
      },
      grid: { left: '3%', right: '4%', bottom: '3%', containLabel: true },
      xAxis: {
        type: 'value',
        axisLabel: { color: '#a1a1aa' },
        splitLine: { lineStyle: { color: '#27272a' } }
      },
      yAxis: {
        type: 'category',
        data: feat.map((x: any) => x.feature).reverse(),
        axisLabel: { color: '#a1a1aa' }
      },
      series: [{
        name: 'Importance (%)',
        type: 'bar',
        data: feat.map((x: any) => x.importance).reverse(),
        itemStyle: {
          color: {
            type: 'linear',
            x: 0, y: 0, x2: 1, y2: 0,
            colorStops: [
              { offset: 0, color: '#ec4899' },
              { offset: 1, color: '#a855f7' }
            ]
          },
          borderRadius: [0, 4, 4, 0]
        }
      }]
    };
  };

  // Chapter Navigation List
  const CHAPTERS = [
    { num: 1, name: "Data Ingestion & Schema Profile", icon: Layers },
    { num: 2, name: "Descriptive Performance Dashboard", icon: BarChart2 },
    { num: 3, name: "Data Quality & Auto-Cleaning Panel", icon: ShieldAlert },
    { num: 4, name: "Diagnostics, Driving Forces & Segments", icon: BrainCircuit },
    { num: 5, name: "Predictive Machine Learning Forecasts", icon: TrendingUp },
    { num: 6, name: "Prescriptive Recommendations Plan", icon: Lightbulb },
    { num: 7, name: "Interactive Presentation Story Deck", icon: Compass },
    { num: 8, name: "Executive Report & Export Center", icon: FileText }
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Background glowing decorations */}
      <div className="fixed top-[-10%] left-[-10%] w-[50vw] h-[50vw] rounded-full bg-purple-900/10 blur-[120px] pointer-events-none animate-pulse-slow"></div>
      <div className="fixed bottom-[-10%] right-[-10%] w-[50vw] h-[50vw] rounded-full bg-blue-900/10 blur-[120px] pointer-events-none animate-pulse-slow"></div>

      {/* Screen 1: Futuristic Landing Page & Auth */}
      <AnimatePresence>
        {!store.user && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex-1 flex flex-col items-center justify-center p-6 z-10"
          >
            <div className="text-center max-w-4xl mb-12">
              <motion.div
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.6 }}
                className="flex items-center justify-center gap-3 mb-6"
              >
                <div className="h-12 w-12 rounded-xl bg-gradient-to-tr from-purple-600 to-pink-500 flex items-center justify-center shadow-lg shadow-purple-500/20">
                  <Sparkles className="h-6 w-6 text-white" />
                </div>
                <span className="text-3xl font-bold bg-gradient-to-r from-white via-purple-300 to-pink-400 bg-clip-text text-transparent">
                  DataNova AI
                </span>
              </motion.div>
              
              <motion.h1 
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.2 }}
                className="text-5xl md:text-7xl font-extrabold tracking-tight mb-6"
              >
                Next-Gen <span className="shine-text">Decision Intelligence</span>
              </motion.h1>
              
              <motion.p 
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.3 }}
                className="text-lg md:text-xl text-zinc-400 max-w-2xl mx-auto leading-relaxed"
              >
                Upload your raw datasets. The AI will profile, clean, analyze, forecast, and generate board-ready recommendations in seconds.
              </motion.p>
            </div>

            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.4 }}
              className="w-full max-w-md glass-panel p-8 rounded-2xl relative overflow-hidden"
            >
              <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-purple-500 to-transparent"></div>
              
              <h2 className="text-2xl font-bold mb-6 text-center">Initialize Workspace</h2>
              
              <form onSubmit={handleLogin} className="space-y-5">
                <div>
                  <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">FullName</label>
                  <div className="relative">
                    <User className="absolute left-3 top-3.5 h-4 w-4 text-zinc-500" />
                    <input 
                      type="text" 
                      placeholder="Jane Doe"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full bg-black/40 border border-zinc-800 rounded-lg py-3 pl-10 pr-4 text-sm focus:outline-none focus:border-purple-500 transition-colors"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">Corporate Email</label>
                  <input 
                    type="email" 
                    placeholder="jane@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-black/40 border border-zinc-800 rounded-lg py-3 px-4 text-sm focus:outline-none focus:border-purple-500 transition-colors"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">Active Workspace</label>
                  <select 
                    value={workspaceName}
                    onChange={(e) => setWorkspaceName(e.target.value)}
                    className="w-full bg-black/40 border border-zinc-800 rounded-lg py-3 px-4 text-sm focus:outline-none focus:border-purple-500 transition-colors"
                  >
                    <option value="Global Operations">Global Operations</option>
                    <option value="Executive Suite">Executive Suite</option>
                    <option value="Customer Insights Hub">Customer Insights Hub</option>
                    <option value="Financial Strategy">Financial Strategy</option>
                  </select>
                </div>

                {errorMsg && (
                  <div className="text-red-500 text-xs flex items-center gap-2">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <button 
                  type="submit"
                  className="w-full py-3.5 px-4 bg-gradient-to-r from-purple-600 to-pink-500 rounded-lg font-semibold hover:shadow-lg hover:shadow-purple-500/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
                >
                  <span>Launch Intelligence Hub</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Screen 2: Interactive Intelligence Dashboard */}
      <AnimatePresence>
        {store.user && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex-1 flex overflow-hidden z-10"
          >
            {/* Left Workspace Panel / Side Bar */}
            <aside className="w-80 border-r border-zinc-900 bg-black/50 backdrop-blur-md flex flex-col justify-between shrink-0">
              <div>
                {/* Brand & Active User info */}
                <div className="p-6 border-b border-zinc-900 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="h-8 w-8 rounded-lg bg-gradient-to-tr from-purple-600 to-pink-500 flex items-center justify-center">
                      <Sparkles className="h-4.5 w-4.5 text-white" />
                    </div>
                    <div>
                      <span className="font-bold text-sm block">DataNova AI</span>
                      <span className="text-[10px] text-zinc-500 font-mono uppercase tracking-wider">{store.user.workspace}</span>
                    </div>
                  </div>
                  <button 
                    onClick={store.logout}
                    className="p-1.5 hover:bg-zinc-800 rounded-md text-zinc-400 hover:text-white transition-colors"
                  >
                    <LogOut className="h-4 w-4" />
                  </button>
                </div>

                {/* Chapter Select List */}
                <div className="p-4 space-y-1.5">
                  <span className="block text-[10px] font-semibold text-zinc-500 uppercase tracking-widest px-3 mb-2">Presentation Chapters</span>
                  {store.activeFile ? (
                    CHAPTERS.map((ch) => {
                      const Icon = ch.icon;
                      const isActive = store.currentChapter === ch.num;
                      return (
                        <button
                          key={ch.num}
                          onClick={() => store.setChapter(ch.num)}
                          className={`w-full text-left py-2.5 px-3 rounded-lg flex items-center gap-3 transition-colors ${
                            isActive 
                              ? 'bg-purple-900/30 border border-purple-500/20 text-purple-200' 
                              : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/30'
                          }`}
                        >
                          <div className={`h-6 w-6 rounded-md flex items-center justify-center font-bold text-xs ${
                            isActive ? 'bg-purple-600 text-white' : 'bg-zinc-900 text-zinc-500'
                          }`}>
                            {ch.num}
                          </div>
                          <span className="text-xs font-medium truncate">{ch.name.split(" ").slice(1).join(" ")}</span>
                        </button>
                      );
                    })
                  ) : (
                    <div className="py-8 px-4 text-center border border-dashed border-zinc-800 rounded-xl bg-zinc-900/10">
                      <UploadCloud className="h-8 w-8 text-zinc-700 mx-auto mb-2" />
                      <p className="text-xs text-zinc-500">Upload a dataset to unlock storytelling chapters.</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom active profile info */}
              <div className="p-4 border-t border-zinc-900 bg-black/40">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 rounded-full bg-zinc-800 flex items-center justify-center">
                    <User className="h-4.5 w-4.5 text-zinc-400" />
                  </div>
                  <div className="overflow-hidden">
                    <span className="text-xs font-semibold block truncate">{store.user.name}</span>
                    <span className="text-[10px] text-zinc-500 block truncate">{store.user.email}</span>
                  </div>
                </div>
              </div>
            </aside>

            {/* Central Workspace Canvas */}
            <main className="flex-1 flex flex-col overflow-hidden bg-gradient-to-b from-black/40 to-black/80">
              
              {/* Header bar */}
              <header className="h-16 border-b border-zinc-900 bg-black/20 px-6 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {store.activeFile ? (
                    <>
                      <div className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></div>
                      <span className="text-xs text-zinc-400">Active dataset:</span>
                      <span className="text-xs font-mono font-semibold bg-zinc-900 py-1 px-2 border border-zinc-800 rounded">{store.activeFile}</span>
                      <button 
                        onClick={store.resetDataset}
                        className="text-xs text-zinc-500 hover:text-zinc-300 flex items-center gap-1.5 ml-2"
                      >
                        <RefreshCcw className="h-3 w-3" />
                        <span>Reset</span>
                      </button>
                    </>
                  ) : (
                    <span className="text-xs text-zinc-500">Awaiting Dataset Ingestion</span>
                  )}
                </div>
                
                {store.activeFile && (
                  <div className="flex items-center gap-2">
                    <button
                      disabled={store.currentChapter === 1}
                      onClick={() => store.setChapter(store.currentChapter - 1)}
                      className="p-1.5 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed border border-zinc-800 rounded-md text-zinc-400 hover:text-white transition-colors"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="text-xs font-semibold text-zinc-500">
                      Chapter {store.currentChapter} / 8
                    </span>
                    <button
                      disabled={store.currentChapter === 8}
                      onClick={() => store.setChapter(store.currentChapter + 1)}
                      className="p-1.5 bg-zinc-900 hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed border border-zinc-800 rounded-md text-zinc-400 hover:text-white transition-colors"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </header>

              {/* Main Content Area */}
              <div className="flex-1 overflow-y-auto p-8">
                
                {/* Loading / Analyzing States */}
                {store.isAnalyzing && (
                  <div className="h-full flex flex-col items-center justify-center">
                    <div className="relative">
                      <div className="h-16 w-16 rounded-full border-2 border-purple-500/20 border-t-purple-500 animate-spin"></div>
                      <Sparkles className="h-6 w-6 text-purple-400 absolute top-5 left-5 animate-pulse" />
                    </div>
                    <span className="mt-4 text-sm font-semibold tracking-wide text-zinc-400">DataNova AI Engine profiling dataset...</span>
                    <span className="mt-1 text-xs text-zinc-500">Running data diagnostics, missing values, anomalies, and forecasting regressions.</span>
                  </div>
                )}

                {/* Main Screens */}
                {!store.isAnalyzing && (
                  <>
                    {/* No Dataset Loaded View */}
                    {!store.activeFile && (
                      <div className="max-w-4xl mx-auto space-y-10 py-10">
                        <div className="text-center space-y-3">
                          <h2 className="text-3xl font-extrabold">Data Ingestion Hub</h2>
                          <p className="text-zinc-400 text-sm max-w-lg mx-auto">
                            Ingest structured database models, spreadsheets, or API endpoints. The engine instantly standardizes variables and models relationships.
                          </p>
                        </div>

                        {/* File Upload Grid */}
                        <div className="grid md:grid-cols-2 gap-8">
                          
                          {/* Left: Drag & Drop */}
                          <div 
                            onDragEnter={handleDrag}
                            onDragOver={handleDrag}
                            onDragLeave={handleDrag}
                            onDrop={handleDrop}
                            onClick={() => fileInputRef.current?.click()}
                            className={`border-2 border-dashed rounded-2xl p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-all ${
                              isDragActive 
                                ? 'border-purple-500 bg-purple-900/10' 
                                : 'border-zinc-800 hover:border-purple-500/50 bg-black/20 hover:bg-zinc-950/20'
                            }`}
                          >
                            <input 
                              type="file"
                              ref={fileInputRef}
                              onChange={handleFileChange}
                              accept=".csv,.xlsx,.xls,.json,.parquet"
                              className="hidden"
                            />
                            <div className="h-14 w-14 rounded-full bg-zinc-900 flex items-center justify-center mb-4 border border-zinc-800">
                              <UploadCloud className="h-7 w-7 text-zinc-400" />
                            </div>
                            <h3 className="font-bold text-sm mb-1">Upload Data Model</h3>
                            <p className="text-zinc-500 text-xs mb-3">Drag & drop CSV, Excel, Parquet or JSON files</p>
                            <span className="text-[10px] text-zinc-500 bg-zinc-900/80 px-2 py-1 border border-zinc-800 rounded">
                              Max 50MB
                            </span>
                          </div>

                          {/* Right: Load Samples */}
                          <div className="glass-panel p-6 rounded-2xl flex flex-col justify-between">
                            <div>
                              <h3 className="font-bold text-sm mb-2 flex items-center gap-2">
                                <Terminal className="h-4 w-4 text-purple-400" />
                                <span>Try Pre-loaded Analytical Models</span>
                              </h3>
                              <p className="text-zinc-500 text-xs mb-6">
                                Load pre-designed corporate analytical datasets to explore complete storytelling dashboards, forecasting models, and recommendations.
                              </p>
                            </div>

                            <div className="space-y-3">
                              {samples.map((name) => (
                                <button
                                  key={name}
                                  onClick={() => handleLoadSample(name)}
                                  className="w-full py-3 px-4 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-lg text-xs font-semibold text-zinc-300 hover:text-white flex items-center justify-between group transition-all"
                                >
                                  <span>{name === 'ecommerce_sales' ? 'E-Commerce Sales Performance' : 'Customer Churn & Retention'}</span>
                                  <ArrowRight className="h-3.5 w-3.5 text-zinc-500 group-hover:text-purple-400 group-hover:translate-x-0.5 transition-all" />
                                </button>
                              ))}
                            </div>
                          </div>

                        </div>
                      </div>
                    )}

                    {/* Dataset Loaded Storyboard Chapters */}
                    {store.activeFile && store.profile && (
                      <div className="max-w-6xl mx-auto">
                        
                        {/* Chapter 1: Ingestion & Intelligence */}
                        {store.currentChapter === 1 && (
                          <motion.div 
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="space-y-8"
                          >
                            <div className="flex items-center justify-between border-b border-zinc-900 pb-5">
                              <div>
                                <h1 className="text-2xl font-bold tracking-tight">Chapter 1: Ingestion & Schema Profile</h1>
                                <p className="text-zinc-500 text-xs mt-1">Deep structure intelligence and diagnostic indicators of raw ingested database.</p>
                              </div>
                              <div className="flex items-center gap-3">
                                <div className="text-right">
                                  <span className="text-[10px] uppercase text-zinc-500 block">Dataset Health Score</span>
                                  <span className="text-2xl font-bold bg-gradient-to-r from-emerald-400 to-teal-500 bg-clip-text text-transparent">
                                    {store.profile.health.health_score}%
                                  </span>
                                </div>
                                <div className="h-10 w-10 rounded-full bg-emerald-950/30 border border-emerald-500/20 flex items-center justify-center">
                                  <CheckCircle className="h-5 w-5 text-emerald-400" />
                                </div>
                              </div>
                            </div>

                            {/* Core Statistics grid */}
                            <div className="grid md:grid-cols-4 gap-6">
                              <div className="glass-panel p-5 rounded-xl">
                                <span className="text-zinc-500 text-[10px] uppercase font-semibold">Total Rows</span>
                                <p className="text-2xl font-extrabold mt-1">{store.profile.rows.toLocaleString()}</p>
                              </div>
                              <div className="glass-panel p-5 rounded-xl">
                                <span className="text-zinc-500 text-[10px] uppercase font-semibold">Total Columns</span>
                                <p className="text-2xl font-extrabold mt-1">{store.profile.columns_count}</p>
                              </div>
                              <div className="glass-panel p-5 rounded-xl">
                                <span className="text-zinc-500 text-[10px] uppercase font-semibold">Business Domain</span>
                                <p className="text-xl font-extrabold mt-1 truncate text-purple-400">{store.profile.domain}</p>
                              </div>
                              <div className="glass-panel p-5 rounded-xl">
                                <span className="text-zinc-500 text-[10px] uppercase font-semibold">Key Metric Column</span>
                                <p className="text-xl font-extrabold mt-1 truncate text-pink-400">`{store.profile.target_column}`</p>
                              </div>
                            </div>

                            {/* Schema Data Dictionary */}
                            <div className="glass-panel rounded-xl overflow-hidden">
                              <div className="px-6 py-4 border-b border-zinc-900 bg-zinc-900/20">
                                <h3 className="font-semibold text-sm">Automated Columns Dictionary</h3>
                              </div>
                              <div className="divide-y divide-zinc-900 max-h-96 overflow-y-auto">
                                {Object.values(store.profile.statistics).map((stat: any) => (
                                  <div key={stat.name} className="px-6 py-3 flex items-center justify-between text-xs hover:bg-zinc-950/20">
                                    <div className="w-1/4">
                                      <span className="font-mono font-bold text-zinc-200">`{stat.name}`</span>
                                    </div>
                                    <div className="w-1/6">
                                      <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[10px] uppercase text-zinc-400">
                                        {stat.type}
                                      </span>
                                    </div>
                                    <div className="w-1/4 text-zinc-500">
                                      {stat.non_null_count} / {store.profile.rows} values
                                    </div>
                                    <div className="w-1/3 text-right text-zinc-400">
                                      {stat.type === 'numerical' && (
                                        <span>Mean: {round(stat.mean, 2)} | Range: {round(stat.min, 2)} - {round(stat.max, 2)}</span>
                                      )}
                                      {stat.type === 'datetime' && (
                                        <span>Timeline: {stat.min} to {stat.max}</span>
                                      )}
                                      {stat.type === 'categorical' && stat.top_categories && (
                                        <span className="truncate block">Top: {Object.keys(stat.top_categories)[0]}</span>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </motion.div>
                        )}

                        {/* Chapter 2: Descriptive Analytics */}
                        {store.currentChapter === 2 && (
                          <motion.div 
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="space-y-8"
                          >
                            <div className="border-b border-zinc-900 pb-5">
                              <h1 className="text-2xl font-bold tracking-tight">Chapter 2: Descriptive Performance Dashboard</h1>
                              <p className="text-zinc-500 text-xs mt-1">Aggregated key metrics and automatically generated timeline charts explaining historical performance.</p>
                            </div>

                            {/* KPI Cards */}
                            <div className="grid md:grid-cols-3 gap-6">
                              {/* KPI Card 1: Metric Sum */}
                              <div className="glass-panel p-6 rounded-xl relative overflow-hidden">
                                <div className="absolute top-0 left-0 w-1 bg-purple-500 h-full"></div>
                                <span className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">Total Historical {store.profile.target_column}</span>
                                <h3 className="text-3xl font-extrabold mt-2">
                                  {store.profile.statistics[store.profile.target_column]?.type === 'numerical' 
                                    ? formatCurrency(((Object.values(store.profile.statistics).find((s: any) => s.name === store.profile.target_column) as any)?.mean || 0) * store.profile.rows)
                                    : store.profile.rows.toLocaleString()}
                                </h3>
                                <p className="text-xs text-zinc-500 mt-2">Sum of active targets over database lifespan</p>
                              </div>

                              {/* KPI Card 2: Average */}
                              <div className="glass-panel p-6 rounded-xl relative overflow-hidden">
                                <div className="absolute top-0 left-0 w-1 bg-pink-500 h-full"></div>
                                <span className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">Average per Record</span>
                                <h3 className="text-3xl font-extrabold mt-2">
                                  {round(store.profile.statistics[store.profile.target_column]?.mean || 0, 2)}
                                </h3>
                                <p className="text-xs text-zinc-500 mt-2">Standard average deviation margin</p>
                              </div>

                              {/* KPI Card 3: Domain Metrics */}
                              <div className="glass-panel p-6 rounded-xl relative overflow-hidden">
                                <div className="absolute top-0 left-0 w-1 bg-blue-500 h-full"></div>
                                <span className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold">Category Density</span>
                                <h3 className="text-3xl font-extrabold mt-2">
                                  {Object.values(store.profile.statistics).filter((x: any) => x.type === 'categorical').length} Categories
                                </h3>
                                <p className="text-xs text-zinc-500 mt-2">Tracked categorical descriptors</p>
                              </div>
                            </div>

                            {/* Charts */}
                            {store.forecast && !store.forecast.error ? (
                              <div className="glass-panel p-6 rounded-xl">
                                <h3 className="font-bold text-sm mb-4">Historical Metric Trend Timeline</h3>
                                <div className="h-96">
                                  <ReactECharts option={getTrendChartOption()} />
                                </div>
                                <div className="mt-4 p-4 bg-zinc-900/30 border border-zinc-800 rounded-lg flex items-start gap-3">
                                  <Sparkles className="h-5 w-5 text-purple-400 shrink-0 mt-0.5" />
                                  <div>
                                    <h4 className="text-xs font-semibold">AI Chart Explanation</h4>
                                    <p className="text-zinc-400 text-xs mt-1">
                                      The chart illustrates historical values for `{store.profile.target_column}` over time. The historical timeline demonstrates typical business cycles.
                                    </p>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="glass-panel p-8 rounded-xl text-center">
                                <BarChart2 className="h-10 w-10 text-zinc-700 mx-auto mb-2" />
                                <p className="text-xs text-zinc-500">No time-series date column detected for historical charting. Ask the AI Analyst for categorical aggregates.</p>
                              </div>
                            )}
                          </motion.div>
                        )}

                        {/* Chapter 3: Data Quality & Auto Cleaning */}
                        {store.currentChapter === 3 && (
                          <motion.div 
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="space-y-8"
                          >
                            <div className="border-b border-zinc-900 pb-5">
                              <h1 className="text-2xl font-bold tracking-tight">Chapter 3: Data Quality & Auto-Cleaning Panel</h1>
                              <p className="text-zinc-500 text-xs mt-1">Audit anomalies, duplicates, and missing indices. Clean parameters recursively below.</p>
                            </div>

                            <div className="grid md:grid-cols-2 gap-8">
                              
                              {/* Left: Quality Audit */}
                              <div className="space-y-6">
                                <div className="glass-panel p-6 rounded-xl">
                                  <h3 className="font-bold text-sm mb-4">Data Quality Diagnostic</h3>
                                  <div className="space-y-4">
                                    <div className="flex items-center justify-between text-xs">
                                      <span className="text-zinc-500">Data Completeness Score</span>
                                      <span className="font-semibold">{round(100 - store.profile.health.missing_percent, 1)}%</span>
                                    </div>
                                    <div className="w-full bg-zinc-900 h-2 rounded-full overflow-hidden">
                                      <div className="bg-emerald-500 h-full" style={{ width: `${100 - store.profile.health.missing_percent}%` }}></div>
                                    </div>

                                    <div className="flex items-center justify-between text-xs">
                                      <span className="text-zinc-500">Duplicate Rows Count</span>
                                      <span className="font-semibold text-orange-400">{store.profile.health.duplicate_count} rows</span>
                                    </div>

                                    <div className="flex items-center justify-between text-xs">
                                      <span className="text-zinc-500">Numerical Outlier Records</span>
                                      <span className="font-semibold text-red-400">{store.profile.health.outlier_count} values</span>
                                    </div>
                                  </div>
                                </div>

                                <div className="glass-panel p-6 rounded-xl bg-orange-950/10 border-orange-500/10">
                                  <h4 className="font-bold text-xs text-orange-400 flex items-center gap-2 mb-2">
                                    <AlertTriangle className="h-4 w-4" />
                                    <span>Cleaning Recommendation</span>
                                  </h4>
                                  <p className="text-zinc-400 text-xs leading-relaxed">
                                    {store.profile.health.health_score < 90 
                                      ? "We detected formatting inconsistencies and missing values. Run the cleaning configurations on the right to normalize data types and clip outliers."
                                      : "The dataset has high overall data quality. However, standardizing columns will maintain predictive model accuracies."}
                                  </p>
                                </div>
                              </div>

                              {/* Right: Cleaning Options */}
                              <div className="glass-panel p-6 rounded-xl flex flex-col justify-between">
                                <div>
                                  <h3 className="font-bold text-sm mb-4">AI Cleaning Settings</h3>
                                  
                                  <div className="space-y-5">
                                    <label className="flex items-start gap-3 cursor-pointer">
                                      <input 
                                        type="checkbox" 
                                        checked={cleanDups}
                                        onChange={(e) => setCleanDups(e.target.checked)}
                                        className="mt-1 rounded bg-zinc-900 border-zinc-800 text-purple-600 focus:ring-0"
                                      />
                                      <div>
                                        <span className="text-xs font-semibold block">Deduplicate Rows</span>
                                        <span className="text-[10px] text-zinc-500 block">Remove completely identical rows in the dataset</span>
                                      </div>
                                    </label>

                                    <div>
                                      <span className="text-xs font-semibold block mb-2">Missing Values Imputation Strategy</span>
                                      <select 
                                        value={cleanMissing}
                                        onChange={(e) => setCleanMissing(e.target.value)}
                                        className="w-full bg-black/45 border border-zinc-800 rounded-lg p-2.5 text-xs text-zinc-300 focus:outline-none"
                                      >
                                        <option value="impute">Fill with Mean / Median / Mode</option>
                                        <option value="drop">Drop rows containing null values</option>
                                      </select>
                                    </div>

                                    <label className="flex items-start gap-3 cursor-pointer">
                                      <input 
                                        type="checkbox" 
                                        checked={cleanOutliers}
                                        onChange={(e) => setCleanOutliers(e.target.checked)}
                                        className="mt-1 rounded bg-zinc-900 border-zinc-800 text-purple-600 focus:ring-0"
                                      />
                                      <div>
                                        <span className="text-xs font-semibold block">Clip Outliers (1.5x IQR)</span>
                                        <span className="text-[10px] text-zinc-500 block">Windsorize extreme values to standard statistical ranges</span>
                                      </div>
                                    </label>
                                  </div>
                                </div>

                                <button
                                  disabled={store.isCleaning}
                                  onClick={handleCleanSubmit}
                                  className="w-full mt-8 py-3 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg font-semibold text-xs flex items-center justify-center gap-2 text-white"
                                >
                                  {store.isCleaning ? (
                                    <>
                                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                                      <span>Recalculating Metrics...</span>
                                    </>
                                  ) : (
                                    <>
                                      <Check className="h-3.5 w-3.5" />
                                      <span>Run Cleaning Operations</span>
                                    </>
                                  )}
                                </button>
                              </div>

                            </div>
                          </motion.div>
                        )}

                        {/* Chapter 4: Diagnostics, Driver Forces & Segments */}
                        {store.currentChapter === 4 && (
                          <motion.div 
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="space-y-8"
                          >
                            <div className="border-b border-zinc-900 pb-5">
                              <h1 className="text-2xl font-bold tracking-tight">Chapter 4: Diagnostics, Driving Forces & Segments</h1>
                              <p className="text-zinc-500 text-xs mt-1">Examine correlation matrices, random forest feature importances, and cluster characteristics.</p>
                            </div>

                            {/* Correlation Matrix & Feature Importance Grid */}
                            <div className="grid md:grid-cols-2 gap-8">
                              
                              {/* Left: Heatmap */}
                              <div className="glass-panel p-6 rounded-xl">
                                <h3 className="font-bold text-sm mb-4">Variable Correlation Heatmap</h3>
                                <div className="h-80">
                                  {Object.keys(store.profile.correlation_matrix).length > 0 ? (
                                    <ReactECharts option={getCorrelationChartOption()} />
                                  ) : (
                                    <div className="h-full flex items-center justify-center text-zinc-500 text-xs">
                                      Not enough numeric variables to render correlation heatmap.
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* Right: Feature Importance */}
                              <div className="glass-panel p-6 rounded-xl">
                                <h3 className="font-bold text-sm mb-4">Driving Forces Importance Model</h3>
                                <div className="h-80">
                                  {store.diagnostics.feature_importance ? (
                                    <ReactECharts option={getFeatureImportanceOption()} />
                                  ) : (
                                    <div className="h-full flex items-center justify-center text-zinc-500 text-xs">
                                      Failed to run RandomForest importance model. Target variable may be invalid.
                                    </div>
                                  )}
                                </div>
                              </div>

                            </div>

                            {/* Customer Segments */}
                            {store.diagnostics.segmentation && (
                              <div className="glass-panel p-6 rounded-xl">
                                <h3 className="font-bold text-sm mb-4">Discovered Data Clusters (K-Means)</h3>
                                <div className="grid md:grid-cols-3 gap-6">
                                  {store.diagnostics.segmentation.map((seg: any) => (
                                    <div key={seg.id} className="p-4 bg-zinc-900/20 border border-zinc-800 rounded-lg">
                                      <div className="flex items-center justify-between mb-3">
                                        <span className="text-xs font-bold text-purple-400">{seg.name}</span>
                                        <span className="text-[10px] text-zinc-500 bg-zinc-900 border border-zinc-800 px-2 py-0.5 rounded">
                                          {seg.size_percentage}%
                                        </span>
                                      </div>
                                      <div className="space-y-1">
                                        {seg.characteristics.length > 0 ? (
                                          seg.characteristics.map((char: string, i: number) => (
                                            <span key={i} className="block text-[10px] text-zinc-400">• {char}</span>
                                          ))
                                        ) : (
                                          <span className="text-[10px] text-zinc-500">Average characteristic balance</span>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </motion.div>
                        )}

                        {/* Chapter 5: Predictions */}
                        {store.currentChapter === 5 && (
                          <motion.div 
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="space-y-8"
                          >
                            <div className="border-b border-zinc-900 pb-5">
                              <h1 className="text-2xl font-bold tracking-tight">Chapter 5: Predictive Machine Learning Forecasts</h1>
                              <p className="text-zinc-500 text-xs mt-1">Holt-Winters exponential smoothing time-series predictions.</p>
                            </div>

                            {store.forecast && !store.forecast.error ? (
                              <div className="glass-panel p-6 rounded-xl">
                                <div className="flex justify-between items-center mb-4">
                                  <h3 className="font-bold text-sm">Holt-Winters Forward Projection</h3>
                                  <span className="text-xs bg-purple-950/30 text-purple-400 border border-purple-500/20 px-2.5 py-1 rounded">
                                    Model Confidence Score: {store.forecast.confidence_score}%
                                  </span>
                                </div>
                                
                                <div className="h-96">
                                  <ReactECharts option={getTrendChartOption()} />
                                </div>
                                
                                <div className="mt-6 p-4 bg-zinc-900/30 border border-zinc-800 rounded-lg">
                                  <h4 className="text-xs font-semibold flex items-center gap-2">
                                    <Cpu className="h-4 w-4 text-purple-400" />
                                    <span>Model Diagnostics</span>
                                  </h4>
                                  <p className="text-zinc-400 text-xs mt-1.5 leading-relaxed">
                                    {store.forecast.message} The forecast features calculated upper and lower 95% confidence intervals, charting volatility thresholds over the predicted period.
                                  </p>
                                </div>
                              </div>
                            ) : (
                              <div className="glass-panel p-8 rounded-xl text-center">
                                <TrendingUp className="h-10 w-10 text-zinc-700 mx-auto mb-2" />
                                <p className="text-xs text-zinc-500">Forecasting unavailable. Ensure the dataset contains a valid datetime variable.</p>
                              </div>
                            )}
                          </motion.div>
                        )}

                        {/* Chapter 6: Recommendations */}
                        {store.currentChapter === 6 && (
                          <motion.div 
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="space-y-8"
                          >
                            <div className="border-b border-zinc-900 pb-5">
                              <h1 className="text-2xl font-bold tracking-tight">Chapter 6: Prescriptive Recommendations Plan</h1>
                              <p className="text-zinc-500 text-xs mt-1">Recommended business actions based on data profiling and analytical outcomes.</p>
                            </div>

                            <div className="grid md:grid-cols-2 gap-6">
                              {store.recommendations && store.recommendations.map((rec: any, idx: number) => (
                                <div key={idx} className="glass-panel p-6 rounded-xl flex flex-col justify-between hover:border-purple-500/20 transition-colors">
                                  <div>
                                    <div className="flex items-center justify-between mb-3">
                                      <span className={`px-2 py-0.5 rounded text-[9px] uppercase font-bold ${
                                        rec.priority === 'High' || rec.priority === 'Critical'
                                          ? 'bg-red-950/40 text-red-400 border border-red-500/25'
                                          : 'bg-yellow-950/40 text-yellow-400 border border-yellow-500/25'
                                      }`}>
                                        {rec.priority} Priority
                                      </span>
                                      <span className="text-[10px] text-zinc-500 font-mono">ROI: {rec.roi}</span>
                                    </div>

                                    <h3 className="font-bold text-sm mb-2 text-zinc-200">{rec.title}</h3>
                                    <p className="text-zinc-400 text-xs leading-relaxed mb-4">{rec.description}</p>
                                  </div>

                                  <div className="flex items-center justify-between border-t border-zinc-900 pt-3 text-[10px] text-zinc-500">
                                    <span>Risk: <b className="text-zinc-300 font-medium">{rec.risk}</b></span>
                                    <span>AI Confidence: <b className="text-zinc-300 font-medium">{rec.confidence}%</b></span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </motion.div>
                        )}

                        {/* Chapter 7: Story Deck */}
                        {store.currentChapter === 7 && (
                          <motion.div 
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="space-y-8"
                          >
                            <div className="border-b border-zinc-900 pb-5">
                              <h1 className="text-2xl font-bold tracking-tight">Chapter 7: Interactive Presentation Story Deck</h1>
                              <p className="text-zinc-500 text-xs mt-1">Scroll through the consolidated slides to read the dataset story.</p>
                            </div>

                            <div className="glass-panel p-8 rounded-2xl bg-zinc-950/30 min-h-96 flex flex-col justify-between">
                              <div className="space-y-6">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs bg-purple-900/40 border border-purple-500/25 text-purple-300 font-bold px-2 py-0.5 rounded">
                                    Slide Narrative
                                  </span>
                                  <span className="text-xs text-zinc-500">Dataset Storyline Summary</span>
                                </div>

                                <div className="space-y-4">
                                  <h2 className="text-3xl font-extrabold tracking-tight">
                                    Decoding `{store.profile.target_column}` Performance Dynamics
                                  </h2>
                                  <p className="text-zinc-400 text-sm leading-relaxed max-w-3xl">
                                    Our diagnostic algorithms profiled this `{store.profile.domain}` dataset. 
                                    With a health index of **{store.profile.health.health_score}%**, the variables are statistical signals of operations. K-Means isolated **{store.diagnostics.segmentation?.length || 3}** clusters, identifying key revenue performance segments. 
                                    The Holt-Winters prediction models project metrics confidence limits. 
                                    We suggest optimizing workflows based on the High Priority recommendation pathways.
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center justify-between border-t border-zinc-900 pt-6 mt-12">
                                <div className="flex items-center gap-3">
                                  <div className="h-2 w-2 rounded-full bg-purple-500"></div>
                                  <span className="text-xs text-zinc-500">Consolidated Executive Presentation</span>
                                </div>
                                <button
                                  onClick={() => store.setChapter(8)}
                                  className="text-xs text-purple-400 hover:text-purple-300 flex items-center gap-1 font-semibold"
                                >
                                  <span>Proceed to Export Center</span>
                                  <ArrowRight className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          </motion.div>
                        )}

                        {/* Chapter 8: Export Center */}
                        {store.currentChapter === 8 && (
                          <motion.div 
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="space-y-8"
                          >
                            <div className="border-b border-zinc-900 pb-5">
                              <h1 className="text-2xl font-bold tracking-tight">Chapter 8: Executive Report & Export Center</h1>
                              <p className="text-zinc-500 text-xs mt-1">Export executive briefings, formatted datasets, or data dictionaries.</p>
                            </div>

                            <div className="grid md:grid-cols-2 gap-8">
                              {/* Left: Export Form */}
                              <div className="glass-panel p-6 rounded-xl flex flex-col justify-between">
                                <div className="space-y-5">
                                  <h3 className="font-bold text-sm">Download Configuration</h3>
                                  
                                  <div className="space-y-3">
                                    <label className="flex items-center gap-3 cursor-pointer p-3 bg-zinc-900/35 border border-zinc-800 rounded-lg hover:border-purple-500/20 transition-all">
                                      <input 
                                        type="radio" 
                                        name="format" 
                                        checked={exportFormat === 'excel'}
                                        onChange={() => setExportFormat('excel')}
                                        className="text-purple-600 focus:ring-0 bg-zinc-950 border-zinc-800"
                                      />
                                      <div>
                                        <span className="text-xs font-semibold block">Microsoft Excel Spreadsheet (.xlsx)</span>
                                        <span className="text-[9px] text-zinc-500 block">Complete multi-sheet workbook containing data dictionaries and recommendations.</span>
                                      </div>
                                    </label>

                                    <label className="flex items-center gap-3 cursor-pointer p-3 bg-zinc-900/35 border border-zinc-800 rounded-lg hover:border-purple-500/20 transition-all">
                                      <input 
                                        type="radio" 
                                        name="format" 
                                        checked={exportFormat === 'markdown'}
                                        onChange={() => setExportFormat('markdown')}
                                        className="text-purple-600 focus:ring-0 bg-zinc-950 border-zinc-800"
                                      />
                                      <div>
                                        <span className="text-xs font-semibold block">Executive Board Briefing (.md / PDF)</span>
                                        <span className="text-[9px] text-zinc-500 block">Rendered markdown briefing outlining diagnostic drivers and recommendations.</span>
                                      </div>
                                    </label>
                                  </div>
                                </div>

                                <button
                                  onClick={handleExport}
                                  className="w-full mt-6 py-3 bg-gradient-to-r from-purple-600 to-pink-500 hover:shadow-lg hover:shadow-purple-500/20 rounded-lg font-semibold text-xs flex items-center justify-center gap-2 text-white transition-all"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  <span>Compile and Export</span>
                                </button>
                              </div>

                              {/* Right: Preview */}
                              <div className="glass-panel p-6 rounded-xl flex flex-col h-[400px]">
                                <h3 className="font-bold text-sm mb-4">Export Briefing Preview</h3>
                                <div className="flex-1 bg-black/45 border border-zinc-900 rounded-lg p-4 font-mono text-[10px] text-zinc-400 overflow-y-auto">
                                  {markdownReport ? (
                                    <pre className="whitespace-pre-wrap">{markdownReport}</pre>
                                  ) : (
                                    <div className="h-full flex items-center justify-center text-zinc-600 text-center">
                                      Configure export settings and click Compile to preview markdown briefing.
                                    </div>
                                  )}
                                </div>
                              </div>

                            </div>
                          </motion.div>
                        )}

                      </div>
                    )}
                  </>
                )}

              </div>
            </main>

            {/* Right Chatbot Panel */}
            {store.activeFile && (
              <aside className="w-96 border-l border-zinc-900 bg-black/60 backdrop-blur-md flex flex-col justify-between shrink-0">
                <div className="p-4 border-b border-zinc-900 bg-black/40 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <BrainCircuit className="h-4.5 w-4.5 text-purple-400" />
                    <span className="font-bold text-xs">AI Chat Analyst</span>
                  </div>
                  <button 
                    onClick={store.clearChat}
                    className="text-[10px] text-zinc-500 hover:text-zinc-300 font-mono"
                  >
                    Clear History
                  </button>
                </div>

                {/* Messages Box */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  {store.chatMessages.map((msg, idx) => (
                    <div 
                      key={idx} 
                      className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
                    >
                      <div className={`max-w-[85%] rounded-xl p-3 text-xs leading-relaxed ${
                        msg.sender === 'user' 
                          ? 'bg-purple-600 text-white rounded-br-none' 
                          : 'bg-zinc-900 border border-zinc-800 text-zinc-300 rounded-bl-none'
                      }`}>
                        {msg.sender === 'ai' && msg.text.startsWith('#') ? (
                          <div className="prose prose-invert prose-xs">
                            {/* Simple Markdown Render */}
                            {msg.text.split('\n').map((line, i) => {
                              if (line.startsWith('###')) return <h4 key={i} className="font-bold text-purple-300 mt-2 mb-1">{line.replace('###', '')}</h4>;
                              if (line.startsWith('-')) return <p key={i} className="ml-2 text-zinc-400">{line}</p>;
                              return <p key={i} className="mb-1">{line}</p>;
                            })}
                          </div>
                        ) : (
                          <p className="whitespace-pre-line">{msg.text}</p>
                        )}
                        
                        {/* Inline Chat charts/tables */}
                        {msg.chart && (
                          <div className="mt-3 bg-black/40 p-2 rounded-lg border border-zinc-800 h-48 w-64">
                            {msg.chart.type === 'forecast' ? (
                              <ReactECharts 
                                option={{
                                  backgroundColor: 'transparent',
                                  grid: { top: 10, bottom: 20, left: 30, right: 10 },
                                  xAxis: { type: 'category', data: [...msg.chart.historical.map((x: any) => x.date.split('-')[2]), ...msg.chart.forecast.map((x: any) => x.date.split('-')[2])], axisLabel: { color: '#71717a', fontSize: 8 } },
                                  yAxis: { type: 'value', axisLabel: { color: '#71717a', fontSize: 8 }, splitLine: { lineStyle: { color: '#18181b' } } },
                                  series: [
                                    { type: 'line', smooth: true, data: msg.chart.historical.map((x: any) => x.value), itemStyle: { color: '#3b82f6' } },
                                    { type: 'line', smooth: true, data: [...msg.chart.historical.map(() => null), ...msg.chart.forecast.map((x: any) => x.value)], itemStyle: { color: '#a855f7' } }
                                  ]
                                }} 
                                style={{ height: '100%', width: '100%' }}
                              />
                            ) : null}
                          </div>
                        )}

                        {msg.table && (
                          <div className="mt-3 overflow-x-auto border border-zinc-800 rounded bg-black/40 text-[9px] max-w-full">
                            <table className="min-w-full divide-y divide-zinc-800 text-left">
                              <thead>
                                <tr>
                                  {msg.table.headers.slice(0, 3).map((h: string) => (
                                    <th key={h} className="px-2 py-1 text-zinc-500 font-mono">{h}</th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-zinc-900 text-zinc-400">
                                {msg.table.rows.slice(0, 3).map((row: any[], i: number) => (
                                  <tr key={i}>
                                    {row.slice(0, 3).map((val: any, j: number) => (
                                      <td key={j} className="px-2 py-1 truncate max-w-[80px]">{val}</td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  {isChatSending && (
                    <div className="flex justify-start">
                      <div className="bg-zinc-900 border border-zinc-800 rounded-xl rounded-bl-none p-3 text-xs text-zinc-500 flex items-center gap-1.5">
                        <RefreshCw className="h-3 w-3 animate-spin text-purple-400" />
                        <span>AI Analyst writing code...</span>
                      </div>
                    </div>
                  )}
                  <div ref={chatEndRef}></div>
                </div>

                {/* Chat Input panel */}
                <form onSubmit={handleChatSend} className="p-4 border-t border-zinc-900 bg-black/40 flex items-center gap-2">
                  <input 
                    type="text" 
                    placeholder="Ask about correlations, clusters..."
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    disabled={isChatSending}
                    className="flex-1 bg-zinc-900 border border-zinc-800 rounded-lg py-2.5 px-3 text-xs text-zinc-300 focus:outline-none focus:border-purple-600 transition-colors disabled:opacity-40"
                  />
                  <button 
                    type="submit"
                    disabled={isChatSending || !chatInput.trim()}
                    className="p-2.5 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 disabled:hover:bg-purple-600 rounded-lg text-white transition-all shrink-0"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </form>
              </aside>
            )}

          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// Utility formatting functions
function round(value: any, decimals: number): number {
  if (value === null || value === undefined || isNaN(value)) return 0;
  return Number(Math.round(Number(value + 'e' + decimals)) + 'e-' + decimals);
}

function formatCurrency(value: any): string {
  const num = Number(value);
  if (isNaN(num)) return '$0';
  if (num >= 1e6) return `$${(num / 1e6).toFixed(1)}M`;
  if (num >= 1e3) return `$${(num / 1e3).toFixed(1)}K`;
  return `$${num.toFixed(2)}`;
}
