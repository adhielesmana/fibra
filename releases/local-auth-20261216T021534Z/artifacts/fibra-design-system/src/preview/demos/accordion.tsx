import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '../../components/ui/accordion';

export function AccordionDemo() {
  return (
    <div className="rounded-xl border bg-card px-6">
      <Accordion type="single" collapsible defaultValue="availability">
        <AccordionItem value="availability">
          <AccordionTrigger>How is port availability shown?</AccordionTrigger>
          <AccordionContent>
            Providers publish each ODP&apos;s total and available port capacity. ISPs can compare availability before requesting a subscription.
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="pricing">
          <AccordionTrigger>Where does the port price come from?</AccordionTrigger>
          <AccordionContent>
            The marketplace resolves a particular port price first, then an ODP price, then a group price.
          </AccordionContent>
        </AccordionItem>
        <AccordionItem value="payment">
          <AccordionTrigger>How do invoices get paid?</AccordionTrigger>
          <AccordionContent>
            Providers and ISPs settle invoices by bank transfer using the payment instructions shown on each invoice.
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}
