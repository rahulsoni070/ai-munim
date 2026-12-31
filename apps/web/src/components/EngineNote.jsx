import { useEngine } from '../hooks.js';

// Honest label: tells the user when no AI model is connected.
export default function EngineNote() {
  const engine = useEngine();
  if (!engine || engine.usesModel) return null;
  return (
    <p className="mb-4 border-l-4 border-thread bg-white px-3 py-2 text-sm">
      <strong>No AI connected.</strong> Simple rules are reading your words, so keep the lines short.
    </p>
  );
}
