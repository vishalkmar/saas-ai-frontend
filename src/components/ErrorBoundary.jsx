import { Component } from 'react';

import { ErrorState } from '@/components/ui/states.jsx';

/**
 * Keeps one broken screen from taking the whole app with it (2026-12-22).
 *
 * Without a boundary React unmounts everything on a render error: a white
 * page, and every other screen gone until a reload. This sits around the page
 * area, so the sidebar stays and the next page opens normally.
 *
 * The commonest cause in production is not a bug: after a deploy, a tab opened
 * earlier asks for a page file that no longer exists. Reloading fetches the
 * new version, so that is done once by itself.
 *
 * @param {object} props
 * @param {string} props.resetKey  a change (the path) clears the error
 */
export class ErrorBoundary extends Component {
  state = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error) {
    return { error };
  }

  static getDerivedStateFromProps(props, state) {
    return props.resetKey === state.resetKey ? null : { error: null, resetKey: props.resetKey };
  }

  componentDidCatch(error) {
    if (isMissingFile(error) && !triedRecently()) window.location.reload();
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <ErrorState
        error={{
          message: isMissingFile(error)
            ? 'This page could not be downloaded. Check your connection, then try again.'
            : 'This page ran into a problem. Your data is safe. Try again, or open another page.',
        }}
        // A page file that failed to load stays failed until a reload.
        onRetry={() => (isMissingFile(error) ? window.location.reload() : this.setState({ error: null }))}
      />
    );
  }
}

/** Each browser words a failed page download its own way. */
const isMissingFile = (error) =>
  /dynamically imported module|importing a module script failed|unable to preload css/i.test(error?.message ?? '');

const KEY = 'reloaded-for-missing-file';

/** One automatic reload a minute: if the file is truly gone, stop and say so. */
function triedRecently() {
  try {
    const last = Number(sessionStorage.getItem(KEY));
    sessionStorage.setItem(KEY, String(Date.now()));
    return Date.now() - last < 60_000;
  } catch {
    // No storage means no memory of having tried; never risk a reload loop.
    return true;
  }
}
