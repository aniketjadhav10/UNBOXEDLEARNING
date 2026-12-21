import { describe, expect, it } from 'vitest';
import { classifyYoutubeVideo } from './youtubeEmbedCheck';

describe('YouTube embed checks', () => {
  it('blocks an owner-disabled embed', () => {
    expect(classifyYoutubeVideo({ status: { embeddable: false, privacyStatus: 'public' } })).toMatchObject({ embeddable: false, reason: expect.stringContaining('owner') });
  });

  it('blocks missing and private videos', () => {
    expect(classifyYoutubeVideo(undefined).embeddable).toBe(false);
    expect(classifyYoutubeVideo({ status: { embeddable: true, privacyStatus: 'private' } }).embeddable).toBe(false);
  });

  it('accepts an accessible embed', () => {
    expect(classifyYoutubeVideo({ status: { embeddable: true, privacyStatus: 'unlisted' }, snippet: { title: 'Lesson' } })).toEqual({ embeddable: true, title: 'Lesson' });
  });
});
