// lane/hoops-powers rig stub (a copy of the hoops-online rig's): next/link as a plain anchor (the rig bundles components without Next).
import React from 'react';
export default function Link({ href, children, ...rest }: { href: string; children?: React.ReactNode } & Record<string, unknown>) {
  return <a href={typeof href === 'string' ? href : '#'} {...(rest as Record<string, unknown>)}>{children}</a>;
}
