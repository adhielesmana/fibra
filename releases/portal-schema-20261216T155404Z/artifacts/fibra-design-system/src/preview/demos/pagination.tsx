import { useState } from 'react';
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '../../components/ui/pagination';

export function PaginationDemo() {
  const [page, setPage] = useState(3);
  const updatePage = (nextPage: number) => (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    setPage(Math.max(1, Math.min(8, nextPage)));
  };

  return (
    <div className="grid gap-3">
      <Pagination>
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious href="#previous" onClick={updatePage(page - 1)} />
          </PaginationItem>
          {[1, 2, 3, 4].map((n) => (
            <PaginationItem key={n}>
              <PaginationLink
                href={`#page-${n}`}
                isActive={page === n}
                aria-label={`Page ${n}`}
                onClick={updatePage(n)}
              >
                {n}
              </PaginationLink>
            </PaginationItem>
          ))}
          <PaginationItem>
            <PaginationEllipsis />
          </PaginationItem>
          <PaginationItem>
            <PaginationLink
              href="#page-8"
              isActive={page === 8}
              aria-label="Page 8"
              onClick={updatePage(8)}
            >
              8
            </PaginationLink>
          </PaginationItem>
          <PaginationItem>
            <PaginationNext href="#next" onClick={updatePage(page + 1)} />
          </PaginationItem>
        </PaginationContent>
      </Pagination>
      <p className="text-center text-xs text-muted-foreground" aria-live="polite">
        Showing page {page} of 8.
      </p>
    </div>
  );
}
