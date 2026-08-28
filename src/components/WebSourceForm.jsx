import { useState } from 'react';
import { Check, Code2, Globe } from 'lucide-react';

import { Button } from '@/components/ui/Button.jsx';
import { Field } from '@/components/ui/Field.jsx';
import { useAddHtml, useAddWebsite } from '@/lib/api/training.js';

/**
 * Adding a website, or pasting the markup of one (modules 16.01, 16.05).
 *
 * ## Two tabs, because they solve different problems
 *
 * **A website** is the normal case: point at documentation and let the crawler
 * read it. **Pasted HTML** is the escape hatch for the two cases the crawler
 * genuinely cannot handle — a page behind a login, and a page that renders its
 * content with JavaScript. Offering only the first leaves those customers with
 * no route at all; offering only the second makes everybody do work a machine
 * should do.
 *
 * ## Why the depth control is a choice of three, not a number
 *
 * "Depth" is jargon. A person adding their documentation knows whether they
 * want *this page*, *this page and what it links to*, or *the section*. A
 * numeric input invites 5, which is thousands of pages of somebody else's
 * server and a support conversation.
 */

const DEPTHS = [
  { value: 0, label: 'Just this page', hint: 'Nothing it links to' },
  { value: 1, label: 'This page and its links', hint: 'One level down — usually right' },
  { value: 2, label: 'The whole section', hint: 'Two levels down; slower, and more of the site' },
];

const REFRESH = [
  { value: null, label: 'Never' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
];

export function WebSourceForm({ agentId, disabled, disabledReason }) {
  const [tab, setTab] = useState('website');

  return (
    <div className="space-y-4">
      <div
        role="tablist"
        aria-label="How to add a page"
        className="flex gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
      >
        {[
          { id: 'website', label: 'A website', icon: Globe },
          { id: 'html', label: 'Paste HTML', icon: Code2 },
        ].map((option) => (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={tab === option.id}
            onClick={() => setTab(option.id)}
            className={`flex flex-1 items-center justify-center gap-2 rounded-md px-3 py-1.5 text-sm transition ${
              tab === option.id
                ? 'bg-white font-medium text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
            }`}
          >
            <option.icon className="size-4" aria-hidden />
            {option.label}
          </button>
        ))}
      </div>

      {disabled ? (
        <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900">
          {disabledReason}
        </p>
      ) : tab === 'website' ? (
        <WebsiteFields agentId={agentId} />
      ) : (
        <HtmlFields agentId={agentId} />
      )}
    </div>
  );
}

function WebsiteFields({ agentId }) {
  const add = useAddWebsite();
  const [url, setUrl] = useState('');
  const [depth, setDepth] = useState(1);
  const [refreshInterval, setRefreshInterval] = useState(null);
  const [failure, setFailure] = useState(null);
  const [added, setAdded] = useState(null);

  async function submit(event) {
    event.preventDefault();
    setFailure(null);
    setAdded(null);

    try {
      const result = await add.mutateAsync({ agentId, url: url.trim(), depth, refreshInterval });
      setAdded(result.data.dataSource.name);
      setUrl('');
    } catch (error) {
      setFailure(error.message ?? 'That site could not be added.');
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {failure ? (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
        >
          {failure}
        </p>
      ) : null}

      {added ? (
        <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
          <Check className="size-4" aria-hidden />
          Added {added}. It is being read now — watch the queue below.
        </p>
      ) : null}

      <Field
        label="Address"
        type="url"
        value={url}
        onChange={(event) => setUrl(event.target.value)}
        placeholder="https://docs.example.com/"
        required
        hint="Only pages on the same site are read."
      />

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-200">
          How much to read
        </legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {DEPTHS.map((option) => (
            <label
              key={option.value}
              className={`cursor-pointer rounded-lg border p-3 transition ${
                depth === option.value
                  ? 'border-indigo-400 bg-indigo-50 dark:border-indigo-500 dark:bg-indigo-950/40'
                  : 'border-slate-200 hover:border-slate-300 dark:border-slate-700'
              }`}
            >
              <input
                type="radio"
                name="depth"
                checked={depth === option.value}
                onChange={() => setDepth(option.value)}
                className="sr-only"
              />
              <span className="block text-sm font-medium text-slate-900 dark:text-white">{option.label}</span>
              <span className="mt-0.5 block text-xs text-slate-500">{option.hint}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
          Read it again
        </span>
        <select
          value={refreshInterval ?? ''}
          onChange={(event) => setRefreshInterval(event.target.value || null)}
          className="rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
        >
          {REFRESH.map((option) => (
            <option key={option.label} value={option.value ?? ''}>
              {option.label}
            </option>
          ))}
        </select>
        {/*
          A website changes; an uploaded PDF does not. This is the only source
          that is worth re-reading on its own, and saying so here is what stops
          somebody wondering why their site went stale.
        */}
        <span className="mt-1 block text-xs text-slate-400">
          A website changes. Uploaded files do not, so only this can be refreshed.
        </span>
      </label>

      <Button type="submit" disabled={add.isPending || !url.trim()}>
        {add.isPending ? 'Reading…' : 'Add website'}
      </Button>
    </form>
  );
}

function HtmlFields({ agentId }) {
  const add = useAddHtml();
  const [title, setTitle] = useState('');
  const [html, setHtml] = useState('');
  const [failure, setFailure] = useState(null);
  const [added, setAdded] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setFailure(null);
    setAdded(false);

    try {
      await add.mutateAsync({ agentId, title: title.trim(), html });
      setAdded(true);
      setTitle('');
      setHtml('');
    } catch (error) {
      setFailure(error.message ?? 'That could not be added.');
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {failure ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {failure}
        </p>
      ) : null}

      {added ? (
        <p className="flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400">
          <Check className="size-4" aria-hidden />
          Added. It is being read now.
        </p>
      ) : null}

      <Field
        label="What is this page?"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="Internal wiki — escalation policy"
        required
        hint="Your agent has no other name for it."
      />

      <label className="block">
        <span className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200">
          The page’s HTML
        </span>
        <textarea
          value={html}
          onChange={(event) => setHtml(event.target.value)}
          rows={10}
          required
          placeholder="<html>…</html>"
          className="w-full rounded-lg border border-slate-200 p-3 font-mono text-xs dark:border-slate-700 dark:bg-slate-950"
        />
        <span className="mt-1 block text-xs text-slate-400">
          For a page behind a login, or one that draws its content with JavaScript — the crawler runs neither.
          In your browser: right-click, Inspect, copy the outer HTML.
        </span>
      </label>

      <Button type="submit" disabled={add.isPending || !html.trim() || !title.trim()}>
        {add.isPending ? 'Reading…' : 'Add page'}
      </Button>
    </form>
  );
}
