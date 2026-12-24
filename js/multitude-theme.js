/**
 * The Multitude: fit vAmigaWeb's fixed-position canvas into the monitor area
 * above the computer case (the shared toolbar, see toolbar.css). Called at
 * the end of scaleVMCanvas() in vAmiga_canvas.js.
 */
function mx_fit_screen(canvas, ratio, reservedRight) {
    const wide = window.matchMedia('(min-width: 700px)').matches;
    ratio /= window.TPP ?? (typeof TPP === "number" ? TPP : 1); // vAmiga counts TPP texels per pixel across
    const bezel = wide ? 32 : 16;
    const keys = document.getElementById('virtual_keyboard');
    const keysHeight = keys && getComputedStyle(keys).display !== 'none' ? keys.offsetHeight : 0;
    // With the keyboard open the controls move to a left column and give the screen their height.
    const column = wide && keysHeight > 0;
    document.body.classList.toggle('mx-keys', column);
    const side = column ? 200 : 0;
    const deck = wide && !column ? (document.getElementById('toolbar')?.offsetHeight ?? 0) + 10 : 0;
    document.documentElement.style.setProperty('--mx-deck', deck + 'px');
    const areaW = window.innerWidth - side - reservedRight - bezel * 2;
    const areaH = window.innerHeight - deck - keysHeight - bezel * 2;
    const width = Math.max(0, Math.min(areaW, areaH * ratio));
    const height = width / ratio;
    Object.assign(canvas.style, {
        width: width + 'px', height: height + 'px', margin: '0', right: 'auto',
        left: side + bezel + (areaW - width) / 2 + 'px',
        top: bezel + (areaH - height) / 2 + 'px',
    });
}

window.addEventListener('resize', function () {
    if (typeof scaleVMCanvas === 'function') scaleVMCanvas();
});
