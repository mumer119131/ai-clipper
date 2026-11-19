import Link from "next/link";
import { ArrowLeft, FolderOpen } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return <div className="workspace-page">
    <PageHeader eyebrow="404 / Page not found" title="Let’s get back to your studio." description="This page may have moved, or the project may have been deleted. Your other projects are waiting in the library." />
    <div className="flex flex-wrap gap-3">
      <Link href="/library" className={buttonVariants()}><FolderOpen aria-hidden /> Open library</Link>
      <Link href="/" className={buttonVariants({variant: "outline"})}><ArrowLeft aria-hidden /> Create clips</Link>
    </div>
  </div>;
}
