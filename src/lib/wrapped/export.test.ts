import {
  EXPORT_FORMAT_NAMES,
  EXPORT_FORMATS,
  exportFileName,
  exportPath,
  formatSize,
} from './export';

describe('wrapped export formats', () => {
  it('are a post and a story, 1080 wide, and only the story has a header', () => {
    expect(EXPORT_FORMAT_NAMES).toEqual(['post', 'story']);
    expect(EXPORT_FORMATS).toEqual({
      post: { width: 1080, height: 1350, header: false },
      story: { width: 1080, height: 1920, header: true },
    });
    expect(formatSize('post')).toBe('1080×1350');
    expect(formatSize('story')).toBe('1080×1920');
  });

  it('name the file after the year, the place in two digits, the screen and the format', () => {
    expect(exportFileName(2026, 7, 'opiniones', 'story')).toBe(
      'wrapped-2026-07-opiniones-story.png',
    );
    expect(exportFileName(2026, 12, 'cierre', 'post')).toBe('wrapped-2026-12-cierre-post.png');
  });

  it('name the video like the image, as an mp4', () => {
    expect(exportFileName(2026, 5, 'conversaciones', 'story', 'mp4')).toBe(
      'wrapped-2026-05-conversaciones-story.mp4',
    );
  });

  it('are downloaded from under the wrapped of the year', () => {
    expect(exportPath(2026, 7, 'story')).toBe('/wrapped/2026/export/7/story');
  });
});
