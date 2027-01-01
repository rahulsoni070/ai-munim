import { useEngine } from '../hooks.js';

// Honest label: tells the user when no AI model is connected.
export default function EngineNote() {
  const engine = useEngine();
  if (!engine || engine.usesModel) return null;
  return (
    <p className="mb-4 rounded-lg border border-thread bg-white px-3 py-2 text-sm">
      <strong>No AI model is connected.</strong> Simple rules are reading your words, so keep the lines short,
      like “2 maggi 28, Ramesh udhaar”.
    </p>
  );
}
