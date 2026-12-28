import * as React from "react"

import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        // 16px: iOS zooms the page into any smaller field.
        "h-12 w-full min-w-0 rounded-lg border border-input bg-transparent px-md text-body-lg text-foreground transition-colors duration-fast placeholder:text-muted-foreground",
        "focus-visible:border-ring focus-visible:outline-1 focus-visible:outline-ring",
        "disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive",
        className
      )}
      {...props}
    />
  )
}

export { Input }
