import axe from 'axe-core';

/**
 * Accessibility check for a rendered screen (Phase 34, module 34.03).
 *
 * Runs axe-core's WCAG 2.1 A/AA rules against what a test rendered. Two
 * rules are off here because jsdom cannot evaluate them, not because they
 * do not matter:
 *
 * - `color-contrast` needs real layout and computed colours. Contrast is
 *   tested from the tokens instead, in tests/contrast.test.js.
 * - `region` wants every element inside a landmark. A test renders one
 *   component without the layout that supplies the landmarks.
 *
 * @param {Element} container
 * @returns {Promise<string[]>} one line per violation; empty when clean
 */
export async function a11yViolations(container) {
  const result = await axe.run(container, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
  });
  return result.violations.map(
    (violation) =>
      `${violation.id}: ${violation.help} — ${violation.nodes
        .slice(0, 3)
        .map((node) => node.target.join(' '))
        .join(', ')}`,
  );
}
