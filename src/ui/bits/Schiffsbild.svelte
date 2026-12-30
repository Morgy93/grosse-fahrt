<script lang="ts">
  import { shipPicture } from '../../scene/studio.ts';
  import { lookKey, type ShipLook } from '../../scene/ship.ts';

  /** Schiffsporträt vor Himmel und See, wie es in jeder Kapitänsstube hängt. */
  let { look, height: tall = 120, frame = false }: { look: ShipLook; height?: number; frame?: boolean } = $props();

  /** Breite zu Höhe der fertigen Bilder. Etwas Himmel darf links und rechts fehlen, das Schiff nicht. */
  const RATIO = 2.4;
  let room = $state(0);
  const height = $derived(room ? Math.min(tall, Math.round(room / RATIO)) : tall);

  let canvas: HTMLCanvasElement;
  let ready = $state(false);
  const key = $derived(lookKey(look));

  $effect(() => {
    void key;
    let drop = (): void => {};
    let seen = false;
    const order = (): void => {
      drop = shipPicture(look, (c) => {
        const ctx = canvas?.getContext('2d');
        if (!ctx) return;
        const dpr = Math.min(2, devicePixelRatio || 1);
        const h = Math.round(tall * dpr);
        canvas.height = h;
        canvas.width = Math.round((h * c.width) / c.height);
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(c, 0, 0, canvas.width, canvas.height);
        ready = true;
      });
    };
    // Bilder außerhalb des sichtbaren Ausschnitts warten, bis man sie braucht.
    const eye = new IntersectionObserver((e) => {
      if (seen || !e.some((x) => x.isIntersecting)) return;
      seen = true;
      eye.disconnect();
      order();
    }, { rootMargin: '160px' });
    eye.observe(canvas);
    return () => {
      eye.disconnect();
      drop();
    };
  });
</script>

<div class={['bild', { frame }]} style:height="{height}px" bind:clientWidth={room} aria-hidden="true">
  <canvas bind:this={canvas} class={{ ready }} style:height="{height}px"></canvas>
  <svg class="wellen" viewBox="0 0 400 40" preserveAspectRatio="none">
    <path d="M0 5 Q12 0 25 5 T50 5 T75 5 T100 5 T125 5 T150 5 T175 5 T200 5 T225 5 T250 5 T275 5 T300 5 T325 5 T350 5 T375 5 T400 5 V40 H0Z" />
    <path class="vorn" d="M0 17 Q16 11 33 17 T66 17 T100 17 T133 17 T166 17 T200 17 T233 17 T266 17 T300 17 T333 17 T366 17 T400 17 V40 H0Z" />
  </svg>
</div>

<style>
  .bild {
    position: relative;
    overflow: hidden;
    background: linear-gradient(var(--luft-1), var(--luft-2) 74%, var(--see-1) 74%, var(--see-1));
  }
  .frame {
    border: 1px solid var(--rahmen);
  }
  canvas {
    position: absolute;
    left: 50%;
    bottom: 0;
    transform: translateX(-50%);
    opacity: 0;
    transition: opacity 0.25s;
  }
  canvas.ready {
    opacity: 1;
  }
  .wellen {
    position: absolute;
    left: 0;
    bottom: 0;
    width: 100%;
    height: 22%;
  }
  .wellen path {
    fill: var(--see-1);
  }
  .wellen .vorn {
    fill: var(--see-2);
  }
</style>
