const duration = 4000;
const maxVisible = 3;
const hiddenStyle = { opacity: 0, transform: 'translateY(-16px) scale(.94)' };
const visibleStyle = { opacity: 1, transform: 'none' };

export function createToast(region, returnFocus) {
    const template = region.querySelector('template');
    const announcement = region.querySelector('.toast-announcement');
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    const style = getComputedStyle(region);
    const timing = {
        duration: parseFloat(style.getPropertyValue('--motion-element')),
        easing: style.getPropertyValue('--motion-easing').trim(),
    };
    const active = [];

    function dismiss(entry) {
        const index = active.indexOf(entry);
        if (index === -1) return;
        active.splice(index, 1);
        clearTimeout(entry.timer);

        const { slot, toast } = entry;
        if (slot.contains(document.activeElement)) returnFocus?.focus();
        if (reducedMotion.matches) {
            slot.remove();
            return;
        }

        // Release the slot immediately and let the rest of the stack close the gap.
        const remaining = active.map(item => [item, item.slot.getBoundingClientRect().top]);
        const top = slot.getBoundingClientRect().top - region.getBoundingClientRect().top;
        const { opacity, transform } = getComputedStyle(toast);
        entry.entrance?.cancel();
        entry.movement?.cancel();
        entry.countdown?.pause();
        slot.style.top = `${top}px`;
        slot.inert = true;
        toast.animate([{ opacity, transform }, hiddenStyle], timing).onfinish = () => slot.remove();

        for (const [item, previousTop] of remaining) {
            item.movement?.cancel();
            const offset = previousTop - item.slot.getBoundingClientRect().top;
            if (offset) {
                item.movement = item.slot.animate(
                    [{ transform: `translateY(${offset}px)` }, { transform: 'none' }],
                    timing,
                );
            }
        }
    }

    return function show(text, tone) {
        const slot = template.content.firstElementChild.cloneNode(true);
        const toast = slot.querySelector('.toast');
        const entry = { slot, toast };
        toast.dataset.tone = tone;
        toast.querySelector('.toast-message').textContent = text;
        toast.querySelector('.toast-close').addEventListener('click', () => dismiss(entry));

        if (active.length === maxVisible) dismiss(active[0]);
        region.append(slot);
        active.push(entry);
        announcement.replaceChildren(text);

        if (!reducedMotion.matches) {
            entry.entrance = toast.animate([hiddenStyle, visibleStyle], timing);
            entry.countdown = toast.querySelector('.toast-progress').animate(
                [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }],
                { duration, easing: 'linear', fill: 'forwards' },
            );
        }
        entry.timer = setTimeout(() => dismiss(entry), duration);
    };
}
