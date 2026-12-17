import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from '../../components/ui/avatar';

export function AvatarDemo() {
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Avatar>
        <AvatarImage src="/fibra-logo.png" alt="Fibra" />
        <AvatarFallback>FI</AvatarFallback>
      </Avatar>
      <Avatar className="h-12 w-12">
        <AvatarFallback className="bg-blue-100 font-semibold text-blue-900">
          NK
        </AvatarFallback>
      </Avatar>
      <Avatar className="h-16 w-16">
        <AvatarFallback className="bg-cyan-100 text-lg font-semibold text-cyan-900">
          ISP
        </AvatarFallback>
      </Avatar>
      <p className="text-sm text-muted-foreground">
        Image, initials, and workspace fallback states.
      </p>
    </div>
  );
}
