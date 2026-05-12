import * as React from 'react';
import { Lock, Sparkles, FileSpreadsheet, ArrowRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

const PROPS = [
 {
 icon: Lock,
 title: 'Read-only by contract',
 body:
 'OAuth to Gmail, M365, and IMAP. Readonly scopes only — never sends, modifies, or deletes mail.',
 chip: 'gmail.readonly',
 },
 {
 icon: Sparkles,
 title: 'Per-field confidence',
 body:
 'AI extracts every column with a 0–1 score. Below the threshold? Goes to a reviewer with the source email.',
 chip: 'confidence: 0.94',
 },
 {
 icon: FileSpreadsheet,
 title: 'CSV / XLSX ready',
 body:
 'One click to a pivot-ready file. Pre-signed download URLs expire in 24h. Bulk reparse on template change.',
 chip: 'export.xlsx',
 },
];

export function ValueProps() {
 return (
 <section className="flex min-h-screen items-center border-b">
 <div className="container mx-auto max-w-6xl px-4 py-20">
 <div className="mx-auto mb-12 max-w-2xl text-center">
 <Badge variant="outline" className="mb-3 font-normal">
 How it works
 </Badge>
 <h2 className="text-balance text-3xl font-bold tracking-tight sm:text-4xl">
 Mail in. Structured data out.
 </h2>
 <p className="mt-3 text-balance text-sm text-muted-foreground sm:text-base">
 Three steps — connect a mailbox, let AI extract supplier emails into 14 typed columns, then export or push to your ERP.
 </p>
 </div>

 <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
 {PROPS.map(({ icon: Icon, title, body, chip }, i) => (
 <div
 key={title}
 className="group relative flex flex-col gap-3 rounded-lg border bg-card p-6 transition-all hover:-translate-y-0.5 hover:border-primary/40"
 >
 <div className="flex items-center justify-between">
 <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-primary/10 text-primary">
 <Icon className="h-4 w-4" />
 </span>
 <span className="text-xs font-mono text-muted-foreground/70">
 0{i + 1}
 </span>
 </div>
 <h3 className="text-base font-semibold tracking-tight">{title}</h3>
 <p className="text-sm leading-relaxed text-muted-foreground">{body}</p>
 <div className="mt-2 inline-flex w-fit items-center gap-1.5 rounded border bg-muted/40 px-2 py-1 font-mono text-[10px] text-muted-foreground">
 <span className="h-1.5 w-1.5 rounded-full bg-success" />
 {chip}
 </div>
 <ArrowRight className="absolute right-4 top-4 h-4 w-4 -translate-x-1 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100 text-muted-foreground" />
 </div>
 ))}
 </div>
 </div>
 </section>
 );
}
