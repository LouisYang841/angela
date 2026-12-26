import { useLayoutEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Drawer } from 'vaul'
import { X } from 'lucide-react'
import TextareaAutosize from 'react-textarea-autosize'

const touch = matchMedia('(pointer: coarse)')
function subscribe(change: () => void) {
  touch.addEventListener('change', change)
  return () => touch.removeEventListener('change', change)
}

export function useTouch() {
  return useSyncExternalStore(subscribe, () => touch.matches)
}

// Safari can pan the visual viewport without changing 100dvh.
export function useKeyboardViewport() {
  useLayoutEffect(() => {
    const viewport = window.visualViewport
    if (!viewport || !touch.matches) return
    const root = document.getElementById('root')!
    function reset() {
      root.style.removeProperty('height')
      root.style.removeProperty('top')
      root.removeAttribute('data-short')
    }
    function fit() {
      if (viewport!.scale !== 1) return reset()
      root.style.height = viewport!.height + 'px'
      root.style.top = viewport!.offsetTop + 'px'
      root.toggleAttribute('data-short', viewport!.height < 500)
    }
    fit()
    viewport.addEventListener('resize', fit)
    viewport.addEventListener('scroll', fit)
    return () => {
      viewport.removeEventListener('resize', fit)
      viewport.removeEventListener('scroll', fit)
      reset()
    }
  }, [])
}

export function TouchMenu({
  label,
  trigger,
  children,
  footer,
}: {
  label: string
  trigger: ReactNode
  children: ReactNode
  footer?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  return (
    <Drawer.Root open={open} onOpenChange={setOpen} repositionInputs={false}>
      <Drawer.Trigger className="menu-trigger" aria-label={label}>
        {trigger}
      </Drawer.Trigger>
      <Drawer.Portal>
        <Drawer.Overlay className="sheet-shade" />
        <Drawer.Content className="sheet" aria-describedby={undefined}>
          <Drawer.Handle />
          <div className="row">
            <Drawer.Title>{label}</Drawer.Title>
            <Drawer.Close aria-label={'Close ' + label.toLowerCase()}>
              <X />
            </Drawer.Close>
          </div>
          <nav
            onClick={(event) => {
              if ((event.target as Element).closest('button')) setOpen(false)
            }}
          >
            {children}
          </nav>
          {footer}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  )
}

export function NativeDraft({
  value,
  change,
  locked,
}: {
  locked: boolean
  value: string
  change: (text: string) => void
}) {
  return (
    <TextareaAutosize
      className="native-draft"
      aria-label="Message Angela"
      placeholder="Message Angela or type /"
      readOnly={locked}
      minRows={1}
      maxRows={5}
      enterKeyHint="enter"
      autoComplete="off"
      value={value}
      onChange={(event) => change(event.target.value)}
    />
  )
}
