import { describe, expect, it } from 'vitest';

import sponsors from '../../db/data/sponsors';
import { sponsorLogo, svgAspect } from '../../packages/starpod/src/lib/sponsor-logo';

describe('svgAspect', () => {
  it('reads the viewBox, with spaces or commas', () => {
    expect(svgAspect('<svg viewBox="0 0 744 675">')).toBeCloseTo(744 / 675);
    expect(svgAspect("<svg xmlns='x' viewBox='-13 0 366,366'>")).toBe(1);
  });

  it('falls back to width and height without a viewBox', () => {
    expect(svgAspect('<svg width="160px" height="40px">')).toBe(4);
  });

  it('gives null for an SVG with no size', () => {
    expect(svgAspect('<svg xmlns="http://www.w3.org/2000/svg">')).toBeNull();
    expect(svgAspect('<svg viewBox="0 0 0 0">')).toBeNull();
  });

  it('reads only the root element', () => {
    expect(svgAspect('<svg viewBox="0 0 10 10"><svg viewBox="0 0 40 10"/></svg>')).toBe(1);
  });
});

describe('sponsorLogo', () => {
  it('passes every whiskey.fm sponsor', () => {
    for (const sponsor of sponsors) {
      expect(sponsorLogo(sponsor), sponsor.name).toHaveProperty('svg');
    }
  });

  it('takes an SVG or PNG URL as it is', () => {
    const png = 'https://cdn.example/logos/acme.png';
    expect(sponsorLogo({ name: 'Acme', img: png })).toEqual({ src: png });
    const svg = 'https://cdn.example/acme.svg?v=2';
    expect(sponsorLogo({ name: 'Acme', img: svg })).toEqual({ src: svg });
  });

  it('draws nothing for a sponsor without a logo', () => {
    expect(sponsorLogo({ name: 'Acme', img: null })).toBeNull();
  });

  it('fails on any other format, naming the sponsor and the rule', () => {
    expect(() => sponsorLogo({ name: 'Acme', img: 'https://cdn.example/acme.jpg' })).toThrow(
      /Acme's logo, .*acme\.jpg, is not an SVG or PNG\. A sponsor logo is a square SVG/
    );
    expect(() => sponsorLogo({ name: 'Acme', img: 'acme.webp' })).toThrow(/is not an SVG or PNG/);
  });

  it('fails on a file that is not there', () => {
    expect(() => sponsorLogo({ name: 'Acme', img: 'missing.svg' })).toThrow(
      /is not in src\/img\/sponsors\//
    );
  });
});
