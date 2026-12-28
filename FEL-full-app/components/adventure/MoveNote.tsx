// Why a press did nothing, in a few words (lane/open-fire; the words are adventure/host/moveNotes). Low on the screen, over the thumbs.
export function MoveNote({ text }: { text: unknown }) {
  if (typeof text !== 'string' || !text) return null;
  return (
    <p role="status" data-testid="adventure-note" className="pointer-events-none absolute inset-x-0 bottom-[24%] z-10 mx-auto w-fit max-w-[80vw] rounded bg-fel-backdrop-70 px-3 py-1 text-center text-base font-bold text-white">{text}</p>
  );
}
