/**
 * The Multitude: reserves space for the permanent left sidebar - now the
 * real shared toolbar built by amiga-toolbar.js, formerly a CSS reskin of
 * vAmigaWeb's own #navbar (see multitude-theme.css and the README's
 * "Architecture rule" section). scaleVMCanvas() in vAmiga_canvas.js calls
 * this exactly like it already calls memview_reserved_width() for the
 * docked memory-view panel - same pattern, just for our sidebar instead.
 * Unaffected by which element occupies that space, so this still works
 * unchanged after the navbar -> shared-toolbar swap.
 */
const MX_SIDEBAR_WIDTH = 220;

function mx_sidebar_reserved_width() {
    return window.matchMedia('(min-width: 700px)').matches ? MX_SIDEBAR_WIDTH : 0;
}

window.addEventListener('resize', function () {
    if (typeof scaleVMCanvas === 'function') scaleVMCanvas();
});
