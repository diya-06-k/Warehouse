import React from 'react';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { Workspace } from './components/Workspace';
import { PropertiesPanel } from './components/PropertiesPanel';
import './App.css';

export function App(): React.JSX.Element {
  return (
    <div className="app-container">
      <Header />
      <div className="app-layout">
        <Sidebar />
        <Workspace />
        <PropertiesPanel />
      </div>
    </div>
  );
}

export default App;
