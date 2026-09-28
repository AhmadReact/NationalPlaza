import { ProductVideoProvider } from '../../generated/prisma/client';
import { parseProductVideoUrl, toProductVideo } from './product-video.util';

describe('parseProductVideoUrl', () => {
  it('canonicalizes YouTube watch, short, shorts, embed, and live links', () => {
    const expected = {
      provider: ProductVideoProvider.YOUTUBE,
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    };

    expect(
      parseProductVideoUrl(
        'https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLxxxx',
      ),
    ).toEqual(expected);
    expect(parseProductVideoUrl('https://youtu.be/dQw4w9WgXcQ?si=abc')).toEqual(
      expected,
    );
    expect(
      parseProductVideoUrl('https://m.youtube.com/shorts/dQw4w9WgXcQ'),
    ).toEqual(expected);
    expect(
      parseProductVideoUrl(
        'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
      ),
    ).toEqual(expected);
    expect(
      parseProductVideoUrl('http://www.youtube.com/live/dQw4w9WgXcQ'),
    ).toEqual(expected);
  });

  it('canonicalizes Facebook watch, page video, reel, share, and fb.watch links', () => {
    expect(
      parseProductVideoUrl('https://www.facebook.com/watch/?v=1234567890'),
    ).toEqual({
      provider: ProductVideoProvider.FACEBOOK,
      url: 'https://www.facebook.com/watch/?v=1234567890',
    });
    expect(
      parseProductVideoUrl(
        'https://www.facebook.com/acme/videos/unboxing/99887766/',
      ),
    ).toEqual({
      provider: ProductVideoProvider.FACEBOOK,
      url: 'https://www.facebook.com/acme/videos/99887766',
    });
    expect(
      parseProductVideoUrl('https://www.facebook.com/reel/555111222'),
    ).toEqual({
      provider: ProductVideoProvider.FACEBOOK,
      url: 'https://www.facebook.com/reel/555111222',
    });
    expect(
      parseProductVideoUrl('https://www.facebook.com/share/v/AbC_12/'),
    ).toEqual({
      provider: ProductVideoProvider.FACEBOOK,
      url: 'https://www.facebook.com/share/v/AbC_12',
    });
    expect(parseProductVideoUrl('https://fb.watch/xyz12/')).toEqual({
      provider: ProductVideoProvider.FACEBOOK,
      url: 'https://www.fb.watch/xyz12',
    });
  });

  it('canonicalizes Instagram reel, post, and tv links', () => {
    expect(
      parseProductVideoUrl(
        'https://www.instagram.com/reel/Cxyz12345AB/?igsh=1',
      ),
    ).toEqual({
      provider: ProductVideoProvider.INSTAGRAM,
      url: 'https://www.instagram.com/reel/Cxyz12345AB',
    });
    expect(
      parseProductVideoUrl('https://www.instagram.com/reels/Cxyz12345AB'),
    ).toEqual({
      provider: ProductVideoProvider.INSTAGRAM,
      url: 'https://www.instagram.com/reel/Cxyz12345AB',
    });
    expect(
      parseProductVideoUrl('https://www.instagram.com/p/Cxyz12345AB/'),
    ).toEqual({
      provider: ProductVideoProvider.INSTAGRAM,
      url: 'https://www.instagram.com/p/Cxyz12345AB',
    });
    expect(
      parseProductVideoUrl(
        'https://www.instagram.com/brand/tv/Cxyz12345AB',
      ),
    ).toEqual({
      provider: ProductVideoProvider.INSTAGRAM,
      url: 'https://www.instagram.com/tv/Cxyz12345AB',
    });
  });

  it('rejects profiles, channels, and other hosts', () => {
    expect(parseProductVideoUrl('https://www.youtube.com/@acme')).toBeNull();
    expect(parseProductVideoUrl('https://www.facebook.com/acme')).toBeNull();
    expect(
      parseProductVideoUrl('https://www.instagram.com/acme/'),
    ).toBeNull();
    expect(parseProductVideoUrl('https://www.tiktok.com/@acme/video/1')).toBeNull();
    expect(parseProductVideoUrl('javascript:alert(1)')).toBeNull();
    expect(parseProductVideoUrl('')).toBeNull();
  });
});

describe('toProductVideo', () => {
  it('builds iframe embed URLs', () => {
    expect(
      toProductVideo(
        ProductVideoProvider.YOUTUBE,
        'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      ),
    ).toEqual({
      provider: ProductVideoProvider.YOUTUBE,
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    });

    expect(
      toProductVideo(
        ProductVideoProvider.FACEBOOK,
        'https://www.facebook.com/watch/?v=1234567890',
      )?.embedUrl,
    ).toBe(
      'https://www.facebook.com/plugins/video.php?href=https%3A%2F%2Fwww.facebook.com%2Fwatch%2F%3Fv%3D1234567890&show_text=false',
    );

    expect(
      toProductVideo(
        ProductVideoProvider.INSTAGRAM,
        'https://www.instagram.com/reel/Cxyz12345AB',
      )?.embedUrl,
    ).toBe('https://www.instagram.com/reel/Cxyz12345AB/embed');
  });

  it('returns null when the product has no video', () => {
    expect(toProductVideo(null, null)).toBeNull();
  });
});
