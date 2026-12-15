import { ExtractedBadge, ExtractedNotice } from '@/components/advice/extracted-notice';
import { findExtractedTema } from '@/data/temas-foro-extraidos';

// Under the author line of a thread nobody wrote by hand: the same notice the extracted consejos
// carry, linking to the conversation the thread came from. If that conversation can no longer be
// found (it was renamed), only the tag is left.
export function ForumExtractedNotice({
  extractedId,
  author,
}: {
  extractedId: string;
  author: string;
}) {
  const source = findExtractedTema(extractedId)?.conversation;
  if (!source) {
    return (
      <p className="leading-5">
        <ExtractedBadge />
      </p>
    );
  }
  return <ExtractedNotice source={source} author={author} />;
}
