export class DragHandler {

  constructor(type, app, html) {
      this.type = type;
      this.handle(app, html);
  }

  handle(app, html) {

      const handle = $(
          `<div class="window-draggable-handle" style="z-index: 1;">
              <i class="fas fa-hand-rock" draggable="true"></i>
          </div>`
      );

      const header = html.find(".window-header");
      header.after(handle);

      const img = handle.find('i')[0];
      img.addEventListener('dragstart', evt => {
          evt.stopPropagation();
          let toTransfer = {
              type: this.type,
              pack: app.document.pack,
              id: app.document.id
          };
          evt.dataTransfer.setData("text/plain", JSON.stringify(toTransfer));
      }, false);

      function callback(mutationsList, observer) {
          mutationsList.forEach(mutation => {
              if (mutation.attributeName === 'class') {
                  if($(mutation.target).attr('class').indexOf('minimized') !== -1) {
                      handle.hide();
                  } else {
                      handle.show();
                  }
              }
          });
      }

      this.mutationObserver = new MutationObserver(callback);
      this.mutationObserver.observe(app.element[0], { attributes: true });
  }

  dispose() {
      this.mutationObserver.disconnect();
  }
}

