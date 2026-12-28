// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { GuidePage } from '../src/features/guide/GuidePage';
import { TOUR } from '../src/features/guide/content';
import { placeCard, Tour } from '../src/features/guide/Tour';
import { startTour, useTour } from '../src/features/guide/tourState';
import { Welcome } from '../src/features/guide/Welcome';
import { setLang, useLang } from '../src/i18n';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event('close')); };
  Element.prototype.scrollIntoView = vi.fn();
});
beforeEach(() => { localStorage.clear(); useTour.setState({ requested: false, step: null }); });
afterEach(() => { cleanup(); act(() => setLang('en')); });

describe('language and bottom bar', () => {
  it('switches the page and remembers the choice', () => {
    // The app root subscribes to the language; this stands in for it.
    const Root = () => { useLang(); return <GuidePage />; };
    render(<Root />);
    expect(screen.getByText('coderpsycho presents')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'TR' }));
    expect(screen.getByText('coderpsycho sunar')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('PIXELMIND nasıl kullanılır');
    expect(document.documentElement.lang).toBe('tr');
    expect(localStorage.getItem('pixelmind.lang')).toBe('tr');
  });
  it('links to both profiles in a new tab', () => {
    render(<GuidePage />);
    for (const [name, url] of [['GitHub', 'https://github.com/coderpsycho81'], ['LinkedIn', 'https://www.linkedin.com/in/coderpsycho/']] as const) {
      const link = screen.getByRole('link', { name });
      expect(link.getAttribute('href')).toBe(url);
      expect(link.getAttribute('rel')).toContain('noopener');
    }
  });
});

describe('welcome', () => {
  it('appears once', () => {
    render(<Welcome />);
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    cleanup();
    render(<Welcome />);
    expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull();
  });
  it('can ask for the tour', () => {
    render(<Welcome />);
    fireEvent.click(screen.getByRole('button', { name: 'Start the tour' }));
    expect(useTour.getState().requested).toBe(true);
  });
});

describe('tour', () => {
  it('moves through every step and changes the view', () => {
    render(<Tour projectId="p1" />);
    act(startTour);
    for (const [i, step] of TOUR.entries()) {
      expect(screen.getByRole('heading', { name: step.title.en })).toBeTruthy();
      expect(location.hash).toContain('p1');
      if (step.view !== 'canvas') expect(location.hash).toContain(step.view);
      fireEvent.click(screen.getByRole('button', { name: i === TOUR.length - 1 ? 'Start working' : 'Next' }));
    }
    expect(useTour.getState().step).toBeNull();
  });
  it('goes back with the arrow key and can be ended early', () => {
    render(<Tour projectId="p1" />);
    act(startTour);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowRight' });
    expect(useTour.getState().step).toBe(1);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowLeft' });
    expect(useTour.getState().step).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'End tour' }));
    expect(useTour.getState().step).toBeNull();
  });
  it('keeps the card on the screen and off small targets', () => {
    const card = { w: 352, h: 220 }, screenSize = { w: 390, h: 700 };
    expect(placeCard(null, card, screenSize)).toEqual({ x: 19, y: 240 });
    expect(placeCard({ x: 350, y: 60, w: 30, h: 30 }, card, screenSize)).toEqual({ x: 26, y: 102 });
    expect(placeCard({ x: 300, y: 660, w: 30, h: 30 }, card, screenSize).y).toBe(428);
    const covered = placeCard({ x: 0, y: 40, w: 390, h: 640 }, card, screenSize);
    expect(covered.y + card.h).toBeLessThanOrEqual(688);
  });
});
