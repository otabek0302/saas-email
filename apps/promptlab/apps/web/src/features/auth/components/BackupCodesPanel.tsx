'use client';

/**
 * Backup codes display panel (TASK-014).
 *
 * SHOWS ONCE. Provides three affordances:
 * - Copy all to clipboard
 * - Download .txt
 * - Print
 * Plus a "I've stored these" confirmation gate before letting the user
 * leave the setup wizard.
 */

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';

interface Props {
 codes: string[];
 /** Triggered after the user confirms they've saved the codes. */
 onConfirm?: () => void;
 confirmLabel?: string;
 className?: string;
}

export function BackupCodesPanel({ codes, onConfirm, confirmLabel = 'I have saved these codes' }: Props) {
 const [copied, setCopied] = React.useState(false);
 const [confirmed, setConfirmed] = React.useState(false);

 async function copyAll() {
 try {
 await navigator.clipboard.writeText(codes.join('\n'));
 setCopied(true);
 setTimeout(() => setCopied(false), 2000);
 } catch {
 setCopied(false);
 }
 }

 function downloadTxt() {
 const content = [
 '# PromptLab — Two-factor backup codes',
 '# Generated: ' + new Date().toISOString(),
 '# Each code can be used ONCE. Keep this file in a safe place.',
 '',
 ...codes,
 ].join('\n');
 const blob = new Blob([content], { type: 'text/plain' });
 const url = URL.createObjectURL(blob);
 const a = document.createElement('a');
 a.href = url;
 a.download = 'promptlab-backup-codes.txt';
 document.body.appendChild(a);
 a.click();
 document.body.removeChild(a);
 URL.revokeObjectURL(url);
 }

 function printCodes() {
 const w = window.open('', '_blank', 'noopener,noreferrer,width=600,height=700');
 if (!w) return;
 w.document.write(
 `<html><head><title>PromptLab backup codes</title>` +
 `<style>body{font-family:ui-monospace,SFMono-Regular,monospace;padding:24px;line-height:1.6;}` +
 `h1{font-family:system-ui,sans-serif;margin-bottom:6px;}` +
 `ol{padding-left:24px;}li{margin:4px 0;font-size:14px;}small{color:#555;}</style>` +
 `</head><body>` +
 `<h1>PromptLab — Two-factor backup codes</h1>` +
 `<small>Generated ${new Date().toISOString()} · Each code can be used once.</small>` +
 `<ol>${codes.map((c) => `<li>${c}</li>`).join('')}</ol>` +
 `</body></html>`,
 );
 w.document.close();
 w.focus();
 w.print();
 }

 return (
 <div className="flex flex-col gap-4 rounded-md border border-warning/30 bg-warning/5 p-4">
 <div>
 <p className="text-sm font-semibold text-foreground">Save these backup codes</p>
 <p className="mt-1 text-xs text-muted-foreground">
 Each code can be used <strong>once</strong> if you lose access to your authenticator.
 These will <strong>not be shown again</strong>.
 </p>
 </div>

 <ul
 aria-label="Backup codes"
 className="grid grid-cols-2 gap-1.5 rounded-md bg-background p-3 font-mono text-sm ring-1 ring-border"
 >
 {codes.map((c) => (
 <li key={c} className="select-all px-1.5 py-0.5 text-foreground">
 {c}
 </li>
 ))}
 </ul>

 <div className="flex flex-wrap gap-2">
 <Button type="button" variant="outline" size="sm" onClick={copyAll}>
 {copied ? 'Copied!' : 'Copy all'}
 </Button>
 <Button type="button" variant="outline" size="sm" onClick={downloadTxt}>
 Download .txt
 </Button>
 <Button type="button" variant="outline" size="sm" onClick={printCodes}>
 Print
 </Button>
 </div>

 {onConfirm ? (
 <div className="flex items-start gap-2 border-t border-warning/20 pt-3">
 <Checkbox
 id="backup-confirm"
 checked={confirmed}
 onCheckedChange={(c) => setConfirmed(c === true)}
 />
 <label htmlFor="backup-confirm" className="text-sm text-foreground select-none">
 {confirmLabel}
 </label>
 </div>
 ) : null}

 {onConfirm ? (
 <Button disabled={!confirmed} onClick={onConfirm}>
 Continue
 </Button>
 ) : null}
 </div>
 );
}
