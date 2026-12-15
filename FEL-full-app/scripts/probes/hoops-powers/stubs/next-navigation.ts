// lane/hoops-powers rig stub (a copy of the hoops-online rig's): next/navigation without the App Router.
export const useRouter = () => ({ push: (h: string) => { (window as unknown as { __pushed?: string[] }).__pushed = [...((window as unknown as { __pushed?: string[] }).__pushed ?? []), h]; }, replace: () => {}, back: () => {}, prefetch: () => {}, refresh: () => {} });
export const usePathname = () => window.location.pathname;
export const useSearchParams = () => new URLSearchParams(window.location.search);
export const redirect = () => { throw new Error('redirect in rig'); };
export const notFound = () => { throw new Error('notFound in rig'); };
