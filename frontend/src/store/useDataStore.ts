import { create } from 'zustand';

export interface User {
  name: string;
  email: string;
  workspace: string;
}

export interface Message {
  sender: 'user' | 'ai';
  text: string;
  chart?: any;
  table?: any;
}

interface DataNovaState {
  // Auth & Workspace
  user: User | null;
  
  // Active Dataset Information
  activeFile: string | null;
  profile: any | null;
  diagnostics: any | null;
  forecast: any | null;
  recommendations: any[] | null;
  
  // Loading & Action states
  isUploading: boolean;
  isAnalyzing: boolean;
  isCleaning: boolean;
  
  // Chat History
  chatMessages: Message[];
  
  // Presentation Navigation (Chapters 1-8)
  currentChapter: number;
  
  // Actions
  login: (name: string, email: string, workspace: string) => void;
  logout: () => void;
  setChapter: (chapter: number) => void;
  setDatasetData: (data: {
    dataset_name: string;
    profile: any;
    diagnostics: any;
    forecast: any;
    recommendations: any[];
  }) => void;
  resetDataset: () => void;
  setUploading: (val: boolean) => void;
  setAnalyzing: (val: boolean) => void;
  setCleaning: (val: boolean) => void;
  addChatMessage: (msg: Message) => void;
  clearChat: () => void;
}

export const useDataStore = create<DataNovaState>((set, get) => ({
  user: null,
  activeFile: null,
  profile: null,
  diagnostics: null,
  forecast: null,
  recommendations: null,
  isUploading: false,
  isAnalyzing: false,
  isCleaning: false,
  chatMessages: [
    {
      sender: 'ai',
      text: "Hello! I am your AI Chat Analyst. Upload a dataset or load one of the sample dashboards, and I can execute queries, calculate segment characteristics, forecast metrics, or list outliers for you."
    }
  ],
  currentChapter: 1,

  login: (name, email, workspace) => set({ user: { name, email, workspace } }),
  logout: () => set({ user: null, activeFile: null, profile: null, diagnostics: null, forecast: null, recommendations: null, currentChapter: 1 }),
  setChapter: (chapter) => set({ currentChapter: chapter }),
  
  setDatasetData: (data) => set({
    activeFile: data.dataset_name,
    profile: data.profile,
    diagnostics: data.diagnostics,
    forecast: data.forecast,
    recommendations: data.recommendations,
    currentChapter: 1, // Reset to first chapter on loading new data
    chatMessages: [
      {
        sender: 'ai',
        text: `Successfully ingested and analyzed \`${data.dataset_name}\`! I've automatically identified a business domain of **${data.profile.domain}**, with **${data.profile.rows}** rows, and a data health rating of **${data.profile.health.health_score}%**. Ask me anything about this data, or scroll through the interactive storytelling presentation!`
      }
    ]
  }),
  
  resetDataset: () => set({
    activeFile: null,
    profile: null,
    diagnostics: null,
    forecast: null,
    recommendations: null,
    currentChapter: 1
  }),
  
  setUploading: (val) => set({ isUploading: val }),
  setAnalyzing: (val) => set({ isAnalyzing: val }),
  setCleaning: (val) => set({ isCleaning: val }),
  
  addChatMessage: (msg) => set((state) => ({
    chatMessages: [...state.chatMessages, msg]
  })),
  
  clearChat: () => set({ chatMessages: [] })
}));
