import React, { useState } from 'react';
import { ChevronRight, Clock, CheckCircle2, XCircle, Trash2 } from 'lucide-react';
import { useHistoryStore } from '../../stores/history.store';

const formatTime = (ts: number) => {
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};

export const HistoryPanel: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false);
  const { entries, clearHistory } = useHistoryStore();

  return (
    <div className="mt-4">
      <div className="flex items-center justify-between px-1 mb-2">
        <button
          onClick={() => setCollapsed(!collapsed)}
          className="flex items-center gap-1 text-[10px] uppercase font-bold tracking-widest text-zinc-600 font-mono hover:text-zinc-400 transition-colors"
        >
          <ChevronRight size={10} className={`transition-transform ${collapsed ? '' : 'rotate-90'}`} />
          History
        </button>
        {!collapsed && entries.length > 0 && (
          <button onClick={clearHistory} title="Clear history" className="text-zinc-700 hover:text-zinc-400 transition-colors">
            <Trash2 size={10} />
          </button>
        )}
      </div>
      {!collapsed && (
        <div className="space-y-1">
          {entries.length === 0 ? (
            <p className="text-[10px] text-zinc-700 px-2">No generation history yet.</p>
          ) : (
            entries.slice(0, 10).map((entry) => (
              <div key={entry.id} className="px-2 py-1.5 rounded bg-zinc-900/60 border border-zinc-900 text-[10px] space-y-0.5">
                <div className="flex items-center gap-1.5">
                  {entry.status === 'completed'
                    ? <CheckCircle2 size={10} className="text-zinc-400 shrink-0" />
                    : <XCircle size={10} className="text-zinc-600 shrink-0" />}
                  <span className="text-zinc-300 truncate">{entry.imageName}</span>
                </div>
                <div className="flex items-center justify-between text-zinc-600 font-mono">
                  <span>{entry.modelDisplayName}</span>
                  <span className="flex items-center gap-1">
                    <Clock size={9} />
                    {formatTime(entry.timestamp)}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
