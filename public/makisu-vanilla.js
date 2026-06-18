// Vanilla JavaScript Implementation of Makisu 3D Dropdown
// Adapted from Justin Windle's original jQuery plugin

(function (window, document) {
  var initialized = false;
  var prefix = (function () {
    var styles = window.getComputedStyle(document.documentElement, ''),
      pre = (Array.prototype.slice
        .call(styles)
        .join('') 
        .match(/-(moz|webkit|ms)-/) || (styles.OLink === '' && ['', 'o'])
      )[1],
      dom = ('WebKit|Moz|MS|O').match(new RegExp('(' + pre + ')', 'i'))[1];
    return '-' + pre + '-';
  })();

  function injectCSS(rule) {
    try {
      var style = document.createElement("style");
      style.innerHTML = rule;
      document.head.appendChild(style);
    } catch (e) {}
  }

  function initCSS() {
    if (initialized) return;
    initialized = true;

    // Unfold
    injectCSS("@keyframes unfold { 0% { transform: rotateX(180deg); } 50% { transform: rotateX(-30deg); } 100% { transform: rotateX(0deg); } }");
    injectCSS("@keyframes unfold-first { 0% { transform: rotateX(-90deg); } 50% { transform: rotateX(60deg); } 100% { transform: rotateX(0deg); } }");
    
    // Fold
    injectCSS("@keyframes fold { 0% { transform: rotateX(0deg); } 100% { transform: rotateX(179deg); } }");
    injectCSS("@keyframes fold-first { 0% { transform: rotateX(0deg); } 100% { transform: rotateX(-179deg); } }");
    
    // Swing out
    injectCSS("@keyframes swing-out { 0% { transform: rotateX(0deg); } 30% { transform: rotateX(-30deg); } 60% { transform: rotateX(15deg); } 100% { transform: rotateX(0deg); } }");
    
    // Swing in
    injectCSS("@keyframes swing-in { 0% { transform: rotateX(0deg); } 50% { transform: rotateX(-10deg); } 90% { transform: rotateX(15deg); } 100% { transform: rotateX(0deg); } }");

    // Shading
    injectCSS("@keyframes unfold-over { 0% { opacity: 1.0; } 100% { opacity: 0.0; } }");
    injectCSS("@keyframes fold-over { 0% { opacity: 0.0; } 100% { opacity: 1.0; } }");

    // Node styles
    injectCSS(".mk-node { position: relative; display: block; transform-style: preserve-3d; transform-origin: 50% 0%; }");
    injectCSS(".mk-face { pointer-events: none; position: absolute; display: block; height: 100%; width: 100%; left: 0; top: 0; }");
  }

  class Makisu {
    constructor(element, options = {}) {
      initCSS();
      this.el = element;
      this.options = Object.assign({
        perspective: 1200,
        shading: "rgba(0,0,0,0.12)",
        selector: ".makisu-item",
        overlap: 0.6,
        speed: 0.8,
        easing: "ease-in-out"
      }, options);

      this.isOpen = false;
      this.kids = Array.from(this.el.querySelectorAll(this.options.selector));
      this.buildHierarchy();
    }

    buildHierarchy() {
      // Build scene graph
      this.root = document.createElement('span');
      this.root.className = 'mk-node mk-root';
      
      let base = this.root;

      this.kids.forEach((item, index) => {
        let anim = "fold" + (!index ? "-first" : "");
        item.style.position = "relative";
        item.style.transformStyle = "preserve-3d";
        item.style.transform = "translateZ(-0.1px)";

        // Back face
        let back = document.createElement('span');
        back.className = 'mk-face mk-back';
        let computedBg = window.getComputedStyle(item).background;
        back.style.background = computedBg !== '' ? computedBg : '#eae4d3';
        back.style.transform = "translateZ(-0.1px)";

        // Over shading
        let over = document.createElement('span');
        over.className = 'mk-face mk-over';
        over.style.transform = "translateZ(0.1px)";
        over.style.background = this.options.shading;
        over.style.opacity = "1";

        // Node
        let node = document.createElement('span');
        node.className = 'mk-node';
        node.style.animation = anim + " 1ms linear 0s 1 normal forwards";

        // Clickable overlay to bypass 3D pointer-events bug
        let clickOverlay = document.createElement('div');
        clickOverlay.style.position = 'absolute';
        clickOverlay.style.top = '0';
        clickOverlay.style.left = '0';
        clickOverlay.style.width = '100%';
        clickOverlay.style.height = '100%';
        clickOverlay.style.transform = 'translateZ(5px)';
        clickOverlay.style.cursor = 'pointer';
        clickOverlay.style.zIndex = '1000';

        item.appendChild(over);
        item.appendChild(back);
        item.appendChild(clickOverlay);
        node.appendChild(item);
        base.appendChild(node);
        base = node;
      });

      this.el.style.perspective = this.options.perspective + "px";
      
      // Make sure the items are hidden if they were direct children
      this.kids.forEach(k => {
          if (k.parentNode === this.el) this.el.removeChild(k);
      });
      
      this.el.appendChild(this.root);
      this.allNodes = Array.from(this.el.querySelectorAll('.mk-node')).filter(n => n !== this.root);
    }

    toggle() {
      if (this.isOpen) this.close();
      else this.open();
    }

    open() {
      let speed = this.options.speed;
      let easing = this.options.easing;
      let overlap = this.options.overlap;

      this.allNodes.forEach((node, index) => {
        let anim = "unfold" + (!index ? "-first" : "");
        let last = index === this.allNodes.length - 1;
        let time = speed * (1 - overlap);
        let wait = index * time;

        node.style.transform = "rotateX(180deg)";
        node.style.animation = anim + " " + speed + "s " + easing + " " + wait + "s 1 normal forwards";

        let over = node.querySelector('.mk-over');
        if (over) {
          let overWait = last ? wait : (index + 1) * time;
          over.style.animation = "unfold-over " + (speed * 0.45) + "s " + easing + " " + overWait + "s 1 normal forwards";
        }
      });

      this.root.style.animation = "swing-out " + (this.allNodes.length * (speed * (1 - overlap)) * 1.4) + "s ease-in-out 0s 1 normal forwards";
      this.isOpen = true;
      this.el.classList.add('open');
    }

    close() {
      let speed = this.options.speed * 0.66;
      let easing = this.options.easing;
      let overlap = this.options.overlap;

      this.allNodes.forEach((node, index) => {
        let anim = "fold" + (!index ? "-first" : "");
        let last = index === 0;
        let time = speed * (1 - overlap);
        let wait = (this.allNodes.length - index - 1) * time;

        node.style.transform = "rotateX(0deg)";
        node.style.animation = anim + " " + speed + "s " + easing + " " + wait + "s 1 normal forwards";

        let over = node.querySelector('.mk-over');
        if (over) {
          let overWait = last ? wait : ((this.allNodes.length - index - 2) * time + speed * 0.35);
          over.style.animation = "fold-over " + (speed * 0.45) + "s " + easing + " " + overWait + "s 1 normal forwards";
        }
      });

      this.root.style.animation = "swing-in " + (this.allNodes.length * (speed * (1 - overlap)) * 1.0) + "s ease-in-out 0s 1 normal forwards";
      this.isOpen = false;
      this.el.classList.remove('open');
    }
  }

  window.Makisu = Makisu;

})(window, document);
