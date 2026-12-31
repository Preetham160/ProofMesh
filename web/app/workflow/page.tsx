import { PageHeader } from "@/components/page-header";
import { SiteHeader } from "@/components/site-header";
import { WorkflowRunner } from "@/components/workflow/runner";

export const metadata = { title: "Workflow · ProofMesh" };

export default function WorkflowPage() {
  return (
    <>
      <SiteHeader current="/workflow" />
      <main id="main" className="mx-auto w-full max-w-[80rem] flex-1 space-y-8 px-4 py-8 sm:px-6">
        <PageHeader eyebrow="Execution timeline" title="Every service call. Every decision. Visible.">
          Follow how ProofMesh searches, retrieves, processes and reports information across its
          connected services. No model is used here.
        </PageHeader>
        <WorkflowRunner />
      </main>
    </>
  );
}
