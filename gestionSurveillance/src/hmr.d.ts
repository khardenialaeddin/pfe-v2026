interface ImportMeta {
  hot?: {
    accept(callback?: () => void): void;
    dispose(callback: () => void): void;
  };
}

declare module '*.css';
declare module '*.scss';
declare module '*.sass';
