import { ARS } from '../config.js';
import * as utilitiesManager from '../utilities.js';
import { LineToBoxCollision } from '../castshape/linetoboxcollision.js';
import { isControlActive, isAltActive, isShiftActive } from '../utilities.js';

/**
 * A helper class for building MeasuredTemplates for actions
 */
class AbilityTemplate extends foundry.canvas.placeables.MeasuredTemplate {
    /**
     * Track the timestamp when the last mouse move event was captured.
     * @type {number}
     */
    #moveTime = 0;

    /* -------------------------------------------- */

    /**
     * The initially active CanvasLayer to re-activate after the workflow is complete.
     * @type {CanvasLayer}
     */
    #initialLayer;

    /* -------------------------------------------- */

    /**
     * Track the bound event handlers so they can be properly canceled later.
     * @type {object}
     */
    #events;

    /* -------------------------------------------- */

    /**
     * A factory method to create an AbilityTemplate instance using provided data from an Item instance
     * @param {Item} item               The Item object for which to construct the template
     * @returns {AbilityTemplate|null}    The template object, or null if the item does not produce a template
     */

    static fromItem(item, templateData) {
        // const target = item.target ?? {};
        // Return the template constructed from the item data
        const cls = CONFIG.MeasuredTemplate.documentClass;
        const template = new cls(templateData, { parent: canvas.scene });

        const object = new this(template);
        object.item = item;
        object.actorSheet = item.actor?.sheet || null;
        return object;
    }

    /* -------------------------------------------- */

    /**
     * Creates a preview of the spell template.
     * @returns {Promise}  A promise that resolves with the final measured template if created.
     */
    drawPreview() {
        const initialLayer = canvas.activeLayer;

        // Draw the template and switch to the template layer
        this.draw();
        this.layer.activate();
        this.layer.preview.addChild(this);

        // Hide the sheet that originated the preview
        this.actorSheet?.minimize();

        // Activate interactivity
        return this.activatePreviewListeners(initialLayer);
    }

    calculateGridTestArea() {
        const points = this.shape?.points
            ? this.shape.points
            : this.shape.radius
            ? [-this.shape.radius, -this.shape.radius, this.shape.radius, this.shape.radius]
            : [this.shape.x, this.shape.y, this.shape.x + this.shape.width, this.shape.y + this.shape.height];

        const shapeBounds = {
            left: Number.MAX_VALUE,
            right: Number.MIN_VALUE,
            top: Number.MAX_VALUE,
            bottom: Number.MIN_VALUE,
            width: function () {
                return this.right - this.left;
            },
            height: function () {
                return this.bottom - this.top;
            },
        };

        for (let c = 0; c < points.length; c += 2) {
            if (points[c] < shapeBounds.left) shapeBounds.left = points[c];
            if (points[c] > shapeBounds.right) shapeBounds.right = points[c];
            if (points[c + 1] < shapeBounds.top) shapeBounds.top = points[c + 1];
            if (points[c + 1] > shapeBounds.bottom) shapeBounds.bottom = points[c + 1];
        }

        // canvas.grid.getSnappedPoint({x:300, y:100}, {mode:CONST.GRID_SNAPPING_MODES.TOP_LEFT_CORNER} )

        // const snappedTopLeft = canvas.grid.getSnappedPosition(shapeBounds.left, shapeBounds.top, 1);
        // const snappedBottomRight = canvas.grid.getSnappedPosition(shapeBounds.right, shapeBounds.bottom, 1);
        const mode = utilitiesManager.getCanvasMode();
        const snappedTopLeft = canvas.grid.getSnappedPoint(
            { x: shapeBounds.left, y: shapeBounds.top },
            { mode, resolution: 1 }
        );
        const snappedBottomRight = canvas.grid.getSnappedPoint(
            { x: shapeBounds.right, y: shapeBounds.bottom },
            { mode, resolution: 1 }
        );
        [shapeBounds.left, shapeBounds.top] = [snappedTopLeft.x, snappedTopLeft.y];
        [shapeBounds.right, shapeBounds.bottom] = [snappedBottomRight.x, snappedBottomRight.y];

        // console.log('shape bounds: ', shapeBounds);
        return shapeBounds;
    }

    MeasuredTemplate_getRectShape(direction, distance, adjustForRoundingError = false) {
        // Generate a rotation matrix to apply the rect against. The base rotation must be rotated
        // CCW by 45° before applying the real direction rotation.
        const matrix = PIXI.Matrix.IDENTITY.rotate(-45 * (Math.PI / 180) + direction);
        // If the shape will be used for collision, shrink the rectangle by a fixed EPSILON amount to account for rounding errors
        const EPSILON = adjustForRoundingError ? 0.0001 : 0;
        // Use simple Pythagoras to calculate the square's size from the diagonal "distance".
        const size = Math.sqrt((distance * distance) / 2) - EPSILON;
        // Create the square's 4 corners with origin being the Top-Left corner and apply the
        // rotation matrix against each.
        const topLeft = matrix.apply(new PIXI.Point(EPSILON, EPSILON));
        const topRight = matrix.apply(new PIXI.Point(size, EPSILON));
        const botLeft = matrix.apply(new PIXI.Point(EPSILON, size));
        const botRight = matrix.apply(new PIXI.Point(size, size));
        // Inject the vector data into a Polygon object to create a closed shape.
        const shape = new PIXI.Polygon([
            topLeft.x,
            topLeft.y,
            topRight.x,
            topRight.y,
            botRight.x,
            botRight.y,
            botLeft.x,
            botLeft.y,
            topLeft.x,
            topLeft.y,
        ]);
        // Add these fields so that the Sequencer mod doesn't have a stroke lol
        shape.x = topLeft.x;
        shape.y = topLeft.y;
        shape.width = size;
        shape.height = size;
        return shape;
    }

    /**
     *
     * Core functionality of templates, will target things within their space
     *
     * @returns
     */
    // updateTargets() {
    //     // Exit early if the current user isn't the template's author.
    //     if (this.document.author.id !== game.userId) return;

    //     // Clear any currently selected targets for this user.
    //     game.user._onUpdateTokenTargets([]);

    //     // If shape-based targeting is disabled or shape is not yet initialized, abort.
    //     if (this.document.flags.ars.targetShapeSelection === 'none' || !this.shape) return;

    //     const grid = canvas.grid;
    //     const d = canvas.dimensions;

    //     // Determine the bounding box of the template in grid-space coordinates.
    //     const shapeBounds = this.calculateGridTestArea();

    //     // Compute number of grid cells to test, padded slightly for border coverage.
    //     const colCount = Math.ceil(shapeBounds.width() / grid.sizeX) + 2;
    //     const rowCount = Math.ceil(shapeBounds.height() / grid.sizeY) + 2;

    //     // Anchor grid offset at the template origin, snapped to top-left of nearest grid square.
    //     const updateTopleft = canvas.grid.getTopLeftPoint({ x: this.document.x, y: this.document.y });
    //     const tx = updateTopleft.x;
    //     const ty = updateTopleft.y;
    //     const cordX = shapeBounds.left + tx;
    //     const cordY = shapeBounds.top + ty;
    //     const offset = grid.getOffset({ x: cordX, y: cordY });
    //     const row0 = offset.i;
    //     const col0 = offset.j;

    //     const hx = grid.sizeX / 2;
    //     const hy = grid.sizeY / 2;

    //     // Extract and normalize shape properties.
    //     let { direction, distance, angle, width } = this.document;
    //     distance *= d.size / d.distance; // convert to pixel units
    //     width *= d.size / d.distance;
    //     angle = Math.toRadians(angle);
    //     direction = Math.toRadians((direction % 360) + 360); // normalize angle

    //     const isRound = game.settings.get('core', 'coneTemplateType') === 'round';

    //     // For round cones, the ray is simply the radius; for flat cones, calculate projection.
    //     const rayLength = isRound ? distance : (distance / Math.sin(Math.PI / 2 - angle / 2)) * Math.sin(Math.PI / 2);

    //     // Coordinates for cone or ray edge lines
    //     let ax1, ay1, bx1, by1, ax2, ay2, bx2, by2;

    //     // Precompute cone geometry edges
    //     if (this.document.t === 'cone') {
    //         [ax1, ay1, bx1, by1] = [
    //             this.document.x,
    //             this.document.y,
    //             this.document.x + Math.cos(direction - angle / 2) * rayLength,
    //             this.document.y + Math.sin(direction - angle / 2) * rayLength,
    //         ];
    //         [ax2, ay2, bx2, by2] = [
    //             this.document.x,
    //             this.document.y,
    //             this.document.x + Math.cos(direction + angle / 2) * rayLength,
    //             this.document.y + Math.sin(direction + angle / 2) * rayLength,
    //         ];
    //     }

    //     // Precompute ray edge geometry
    //     if (this.document.t === 'ray') {
    //         [ax1, ay1] = [
    //             this.document.x + Math.cos(direction - Math.PI / 2) * (width / 2),
    //             this.document.y + Math.sin(direction - Math.PI / 2) * (width / 2),
    //         ];
    //         [bx1, by1] = [ax1 + Math.cos(direction) * distance, ay1 + Math.sin(direction) * distance];
    //         [ax2, ay2] = [
    //             this.document.x + Math.cos(direction + Math.PI / 2) * (width / 2),
    //             this.document.y + Math.sin(direction + Math.PI / 2) * (width / 2),
    //         ];
    //         [bx2, by2] = [ax2 + Math.cos(direction) * distance, ay2 + Math.sin(direction) * distance];
    //     }

    //     const r2 = distance * distance; // precompute radius² for circle/cone checks

    //     // Helper function for filtering tokens by disposition
    //     const shouldTargetToken = (token) => {
    //         let isHostile = token.isHostile;

    //         if (this.item.actor && token.actor) {
    //             isHostile =
    //                 (this.item.actor.type === 'character' && token.isHostile) ||
    //                 (this.item.actor.type !== 'character' && !this.item.isHostile && token.isHostile) ||
    //                 (this.item.actor.type !== 'character' && this.item.isHostile && token.actor.type === 'character');
    //         }

    //         switch (this.document.flags.ars.targetShapeSelection) {
    //             case 'hostile':
    //                 return isHostile;
    //             case 'friendly':
    //                 return !isHostile;
    //             case 'all':
    //             case 'default':
    //                 return true;
    //             default:
    //                 return false;
    //         }
    //     };

    //     // Iterate over each test grid cell within the bounding box
    //     for (let r = -1; r < rowCount; r++) {
    //         for (let c = -1; c < colCount; c++) {
    //             const cordI = row0 + r;
    //             const cordJ = col0 + c;
    //             const loopTopLeft = grid.getTopLeftPoint({ i: cordI, j: cordJ });
    //             const gx = loopTopLeft.x;
    //             const gy = loopTopLeft.y;

    //             // Compute center point of the grid cell
    //             const testX = gx + hx;
    //             const testY = gy + hy;
    //             const testRect = new PIXI.Rectangle(gx, gy, grid.sizeX, grid.sizeY).normalize();
    //             let contains = false;

    //             // Shape-specific geometry tests
    //             switch (this.document.t) {
    //                 case 'rect': {
    //                     const rect = this.MeasuredTemplate_getRectShape(direction, distance, true);
    //                     if (rect instanceof PIXI.Polygon) {
    //                         contains = this.shape.contains(testX - this.document.x, testY - this.document.y);
    //                         if (contains) break;

    //                         // Translate polygon points to scene space
    //                         [ax1, ay1, bx1, by1, bx2, by2, ax2, ay2] = rect.points.map(
    //                             (e, i) => e + (i % 2 ? this.document.y : this.document.x)
    //                         );

    //                         contains =
    //                             LineToBoxCollision.cohenSutherlandLineClipAndDraw(ax1, ay1, bx1, by1, testRect) ||
    //                             LineToBoxCollision.cohenSutherlandLineClipAndDraw(bx1, by1, bx2, by2, testRect) ||
    //                             LineToBoxCollision.cohenSutherlandLineClipAndDraw(bx2, by2, ax2, ay2, testRect) ||
    //                             LineToBoxCollision.cohenSutherlandLineClipAndDraw(ax2, ay2, ax1, ay1, testRect);
    //                     } else {
    //                         // Rect fallback for simple axis-aligned boxes
    //                         rect.x += this.document.x;
    //                         rect.y += this.document.y;
    //                         rect.width -= 1;
    //                         rect.height -= 1;
    //                         contains = !(
    //                             rect.left >= testRect.right ||
    //                             rect.right <= testRect.left ||
    //                             rect.top >= testRect.bottom ||
    //                             rect.bottom <= testRect.top
    //                         );
    //                     }
    //                     break;
    //                 }

    //                 case 'ray': {
    //                     contains = this.shape.contains(testX - this.document.x, testY - this.document.y);
    //                     if (contains) break;

    //                     // Line-edge tests
    //                     contains =
    //                         LineToBoxCollision.cohenSutherlandLineClipAndDraw(ax1, ay1, bx1, by1, testRect) ||
    //                         LineToBoxCollision.cohenSutherlandLineClipAndDraw(ax2, ay2, bx2, by2, testRect) ||
    //                         LineToBoxCollision.cohenSutherlandLineClipAndDraw(ax1, ay1, ax2, ay2, testRect) ||
    //                         LineToBoxCollision.cohenSutherlandLineClipAndDraw(bx1, by1, bx2, by2, testRect);
    //                     break;
    //                 }

    //                 case 'cone': {
    //                     contains = this.shape.contains(testX - this.document.x, testY - this.document.y);
    //                     if (contains) break;

    //                     contains =
    //                         LineToBoxCollision.cohenSutherlandLineClipAndDraw(ax1, ay1, bx1, by1, testRect) ||
    //                         LineToBoxCollision.cohenSutherlandLineClipAndDraw(ax2, ay2, bx2, by2, testRect);
    //                     if (contains) break;

    //                     if (isRound) {
    //                         const testPoint = (x, y) => {
    //                             const dx = x - this.document.x;
    //                             const dy = y - this.document.y;
    //                             return dx * dx + dy * dy <= r2;
    //                         };

    //                         const testAngle = (vx, vy) => {
    //                             const mag = Math.sqrt(vx * vx + vy * vy);
    //                             vx /= mag;
    //                             let vecAngle = Math.acos(vx);
    //                             if (vy < 0) vecAngle = Math.PI * 2 - vecAngle;
    //                             const minAngle = direction - angle / 2;
    //                             const maxAngle = direction + angle / 2;
    //                             if (minAngle < 0) return vecAngle <= maxAngle || vecAngle >= Math.PI * 2 + minAngle;
    //                             else if (maxAngle > Math.PI * 2)
    //                                 return vecAngle <= maxAngle - Math.PI * 2 || vecAngle >= minAngle;
    //                             else return vecAngle <= maxAngle && vecAngle >= minAngle;
    //                         };

    //                         for (const [x, y] of [
    //                             [testRect.left, testRect.top],
    //                             [testRect.right, testRect.top],
    //                             [testRect.left, testRect.bottom],
    //                             [testRect.right, testRect.bottom],
    //                         ]) {
    //                             const vx = x - this.document.x;
    //                             const vy = y - this.document.y;
    //                             if (vx * vx + vy * vy <= r2 && testAngle(vx, vy)) {
    //                                 contains = true;
    //                                 break;
    //                             }
    //                         }
    //                     } else {
    //                         contains = LineToBoxCollision.cohenSutherlandLineClipAndDraw(bx1, by1, bx2, by2, testRect);
    //                     }

    //                     break;
    //                 }

    //                 case 'circle': {
    //                     const dx = testX - this.document.x;
    //                     const dy = testY - this.document.y;
    //                     contains = dx * dx + dy * dy <= r2;
    //                     if (contains) break;

    //                     const circleX = this.document.x;
    //                     const circleY = this.document.y;
    //                     const closestX = Math.max(testRect.left, Math.min(circleX, testRect.right));
    //                     const closestY = Math.max(testRect.top, Math.min(circleY, testRect.bottom));
    //                     const dxc = circleX - closestX;
    //                     const dyc = circleY - closestY;
    //                     contains = dxc * dxc + dyc * dyc <= r2;
    //                     break;
    //                 }
    //             }

    //             // Skip this grid cell if it wasn't intersected
    //             if (!contains) continue;

    //             // Check each token against the current grid cell for targeting
    //             for (const token of canvas.tokens.placeables) {
    //                 const tokenRect = token.bounds;
    //                 const pointsToTest = [
    //                     [tokenRect.left, tokenRect.top],
    //                     [tokenRect.right, tokenRect.top],
    //                     [tokenRect.left, tokenRect.bottom],
    //                     [tokenRect.right, tokenRect.bottom],
    //                     [token.center.x, token.center.y],
    //                 ];

    //                 // Token is considered inside if any of its bounds lie within the shape
    //                 const inTemplate = pointsToTest.some(([x, y]) =>
    //                     this.shape.contains(x - this.document.x, y - this.document.y)
    //                 );

    //                 // Apply targeting if shape match + disposition rules pass
    //                 if (inTemplate && shouldTargetToken(token)) {
    //                     token.setTarget(true, {
    //                         user: game.user,
    //                         releaseOthers: false,
    //                         groupSelection: true,
    //                     });
    //                 }
    //             }
    //         }
    //     }
    // }

    //--------------------------------------------------------------------------
    // --- Supporting Geometry Helpers for updateTargets ---

    // --- Supporting Geometry Helpers for updateTargets ---

    /**
     * Check whether a line segment (x1,y1)-(x2,y2) intersects any of the edges of a rectangle.
     * @param {PIXI.Rectangle} rect - The bounding rectangle to test against.
     * @returns {boolean} True if any edge of the rectangle intersects the line.
     */
    rectLineIntersect(rect, x1, y1, x2, y2) {
        // Define the 4 edges of the rectangle
        const lines = [
            [rect.left, rect.top, rect.right, rect.top], // Top
            [rect.right, rect.top, rect.right, rect.bottom], // Right
            [rect.right, rect.bottom, rect.left, rect.bottom], // Bottom
            [rect.left, rect.bottom, rect.left, rect.top], // Left
        ];

        // Test intersection between the line and each edge of the rectangle
        for (const [rx1, ry1, rx2, ry2] of lines) {
            if (this.segmentsIntersect(x1, y1, x2, y2, rx1, ry1, rx2, ry2)) return true;
        }

        return false;
    }

    /**
     * Determine whether two line segments intersect.
     * @returns {boolean} True if the two segments intersect.
     */
    segmentsIntersect(ax1, ay1, ax2, ay2, bx1, by1, bx2, by2) {
        const d = (ax2 - ax1) * (by2 - by1) - (ay2 - ay1) * (bx2 - bx1);
        if (d === 0) return false; // Segments are parallel, no intersection

        const u = ((bx1 - ax1) * (by2 - by1) - (by1 - ay1) * (bx2 - bx1)) / d;
        const v = ((bx1 - ax1) * (ay2 - ay1) - (by1 - ay1) * (ax2 - ax1)) / d;

        return u >= 0 && u <= 1 && v >= 0 && v <= 1;
    }

    // --- Main Targeting Logic ---

    /**
     * Identify tokens within the area of effect of the template and apply targeting rules.
     */
    updateTargets() {
        // Only the template's author can assign targets
        if (this.document.author.id !== game.userId) return;

        // Clear existing user targets
        game.user._onUpdateTokenTargets([]);

        // Exit early if targeting is disabled or the shape is invalid
        if (this.document.flags.ars.targetShapeSelection === 'none' || !this.shape) return;

        // Extract and normalize template data
        const d = canvas.dimensions;
        let { direction, distance, angle, width } = this.document;
        distance *= d.size / d.distance;
        width *= d.size / d.distance;
        angle = Math.toRadians(angle);
        direction = Math.toRadians((direction % 360) + 360);
        const r2 = distance * distance;

        const originX = this.document.x;
        const originY = this.document.y;
        const shape = this.shape; // PIXI.Polygon or PIXI.Circle

        /**
         * Determine whether a token should be targeted based on ARS disposition logic.
         */
        const shouldTargetToken = (token) => {
            let isHostile = token.isHostile;

            if (this.item.actor && token.actor) {
                isHostile =
                    (this.item.actor.type === 'character' && token.isHostile) ||
                    (this.item.actor.type !== 'character' && !this.item.isHostile && token.isHostile) ||
                    (this.item.actor.type !== 'character' && this.item.isHostile && token.actor.type === 'character');
            }

            switch (this.document.flags.ars.targetShapeSelection) {
                case 'hostile':
                    return isHostile;
                case 'friendly':
                    return !isHostile;
                case 'all':
                case 'default':
                    return true;
                default:
                    return false;
            }
        };

        /**
         * Determine if a token intersects with the current template shape.
         * Supports both polygon and circle shapes, including edge intersection detection.
         */
        const tokenIntersectsTemplate = (token) => {
            const bounds = token.bounds;

            // Token corners and center for inclusion test
            const pointsToTest = [
                [bounds.left, bounds.top],
                [bounds.right, bounds.top],
                [bounds.left, bounds.bottom],
                [bounds.right, bounds.bottom],
                [token.center.x, token.center.y],
            ];

            // Polygon (cone, ray, rect)
            if (shape instanceof PIXI.Polygon) {
                // Check if any point of the token is inside the polygon
                if (pointsToTest.some(([x, y]) => shape.contains(x - originX, y - originY))) return true;

                // Check if any polygon edge intersects token bounds
                const poly = shape.points;
                for (let i = 0; i < poly.length; i += 2) {
                    const x1 = poly[i] + originX;
                    const y1 = poly[i + 1] + originY;
                    const x2 = poly[(i + 2) % poly.length] + originX;
                    const y2 = poly[(i + 3) % poly.length] + originY;

                    if (this.rectLineIntersect(bounds, x1, y1, x2, y2)) return true;
                }
            }

            // Circle (sphere)
            if (shape instanceof PIXI.Circle) {
                const cx = shape.x + originX;
                const cy = shape.y + originY;
                return pointsToTest.some(([x, y]) => {
                    const dx = x - cx;
                    const dy = y - cy;
                    return dx * dx + dy * dy <= r2;
                });
            }

            return false;
        };

        // Evaluate all tokens on the canvas
        for (const token of canvas.tokens.placeables) {
            if (tokenIntersectsTemplate(token) && shouldTargetToken(token)) {
                token.setTarget(true, {
                    user: game.user,
                    releaseOthers: false,
                    groupSelection: true,
                });
            }
        }
    }

    /* -------------------------------------------- */

    /**
     * Activate listeners for the template preview
     * @param {CanvasLayer} initialLayer  The initially active CanvasLayer to re-activate after the workflow is complete
     * @returns {Promise}                 A promise that resolves with the final measured template if created.
     */
    activatePreviewListeners(initialLayer) {
        return new Promise((resolve, reject) => {
            this.#initialLayer = initialLayer;
            this.#events = {
                cancel: this._onCancelPlacement.bind(this),
                confirm: this._onConfirmPlacement.bind(this),
                move: this._onMovePlacement.bind(this),
                resolve,
                reject,
                rotate: this._onRotatePlacement.bind(this),
            };

            // Activate listeners
            canvas.stage.on('mousemove', this.#events.move);
            canvas.stage.on('mousedown', this.#events.confirm);
            canvas.app.view.oncontextmenu = this.#events.cancel;
            canvas.app.view.onwheel = this.#events.rotate;
        });
    }

    /* -------------------------------------------- */

    /**
     * Shared code for when template placement ends by being confirmed or canceled.
     * @param {Event} event  Triggering event that ended the placement.
     */
    async _finishPlacement(event) {
        this.layer._onDragLeftCancel(event);
        canvas.stage.off('mousemove', this.#events.move);
        canvas.stage.off('mousedown', this.#events.confirm);
        canvas.app.view.oncontextmenu = null;
        canvas.app.view.onwheel = null;
        this.#initialLayer.activate();
        await this.actorSheet?.maximize();
    }

    /* -------------------------------------------- */

    /**
     * Move the template preview when the mouse moves.
     * @param {Event} event  Triggering mouse event.
     */
    _onMovePlacement(event) {
        event.stopPropagation();
        const now = Date.now(); // Apply a 20ms throttle
        if (now - this.#moveTime <= 20) return;
        const center = event.data.getLocalPosition(this.layer);
        const interval = canvas.grid.type === CONST.GRID_TYPES.GRIDLESS ? 0 : 2;
        // const snapped = canvas.grid.getSnappedPosition(center.x, center.y, interval);
        const mode = utilitiesManager.getCanvasMode();
        const snapped = canvas.grid.getSnappedPoint({ x: center.x, y: center.y }, { mode, resolution: 1 });
        //const defaultOutOfRangeFillColor = "#696df2";
        //const defaultFillColor = this.document.flags.ars.fillColor;

        if (isControlActive()) {
            this.document.updateSource({ x: center.x, y: center.y });
        } else {
            this.document.updateSource({ x: snapped.x, y: snapped.y });
        }

        let objectDistance = 0;

        if (this.document.t == 'rect') {
            objectDistance =
                (Math.sqrt(
                    Math.pow(
                        this.document.flags.ars.actorOrigin_x -
                            (snapped.x +
                                (Math.cos((this.document.direction * Math.PI) / 180) *
                                    this.document.distance *
                                    canvas.grid.sizeX) /
                                    canvas.dimensions.distance /
                                    2),
                        2
                    ) +
                        Math.pow(
                            this.document.flags.ars.actorOrigin_y -
                                (snapped.y +
                                    (Math.sin((this.document.direction * Math.PI) / 180) *
                                        this.document.distance *
                                        canvas.grid.sizeX) /
                                        canvas.dimensions.distance /
                                        2),
                            2
                        )
                ) /
                    canvas.grid.sizeX) *
                canvas.dimensions.distance;
        } else if (this.document.flags.ars.orientCenter == true) {
            objectDistance =
                (Math.sqrt(
                    Math.pow(
                        this.document.flags.ars.actorOrigin_x -
                            (snapped.x +
                                (Math.cos((this.document.direction * Math.PI) / 180) *
                                    this.document.distance *
                                    canvas.grid.sizeX) /
                                    canvas.dimensions.distance /
                                    2),
                        2
                    ) +
                        Math.pow(
                            this.document.flags.ars.actorOrigin_y -
                                (snapped.y +
                                    (Math.sin((this.document.direction * Math.PI) / 180) *
                                        this.document.distance *
                                        canvas.grid.sizeX) /
                                        canvas.dimensions.distance /
                                        2),
                            2
                        )
                ) /
                    canvas.grid.sizeX) *
                canvas.dimensions.distance;
        } else {
            objectDistance =
                (Math.sqrt(
                    Math.pow(this.document.flags.ars.actorOrigin_x - snapped.x, 2) +
                        Math.pow(this.document.flags.ars.actorOrigin_y - snapped.y, 2)
                ) /
                    canvas.grid.sizeX) *
                canvas.dimensions.distance;
        }

        // Change color of template shape if placement exceeds the range of the spell
        if (objectDistance > this.document.flags.ars.spellrange) {
            this.document.updateSource({
                fillColor: foundry.utils.isEmpty(this.document.flags?.ars?.outOfRangeColor)
                    ? '#ff336b'
                    : this.document.flags.ars.outOfRangeColor,
            });
        } else {
            this.document.updateSource({
                fillColor: foundry.utils.isEmpty(this.document.flags?.ars?.inRangeColor)
                    ? '#6bff33'
                    : this.document.flags.ars.inRangeColor,
            });
        }
        this.refresh();

        // Update Targeting
        this.updateTargets();

        this.#moveTime = now;
    }

    /* -------------------------------------------- */

    /**
     * Rotate the template preview by 3˚ increments when the mouse wheel is rotated.
     * @param {Event} event  Triggering mouse event.
     */
    _onRotatePlacement(event) {
        if (isControlActive()) event.preventDefault(); // Avoid zooming the browser window
        event.stopPropagation();
        const delta = canvas.grid.type > CONST.GRID_TYPES.SQUARE ? 30 : 15;
        const snap = event.shiftKey ? delta : 5;
        const update = {
            direction: this.document.direction + snap * Math.sign(event.deltaY),
        };
        this.document.updateSource(update);
        this.refresh();
        // Update Targeting
        this.updateTargets();
    }

    /* -------------------------------------------- */

    /**
     * Confirm placement when the left mouse button is clicked.
     * @param {Event} event  Triggering mouse event.
     */
    async _onConfirmPlacement(event) {
        await this._finishPlacement(event);
        const interval = canvas.grid.type === CONST.GRID_TYPES.GRIDLESS ? 0 : 2;
        // const destination = canvas.grid.getSnappedPosition(this.document.x, this.document.y, interval);
        const mode = utilitiesManager.getCanvasMode();
        const destination = canvas.grid.getSnappedPoint({ x: this.document.x, y: this.document.y }, { mode, resolution: 1 });
        this.document.updateSource(destination);
        // Update Targeting
        this.updateTargets();
        this.#events.resolve(canvas.scene.createEmbeddedDocuments('MeasuredTemplate', [this.document.toObject()]));
    }

    /* -------------------------------------------- */

    /**
     * Cancel placement when the right mouse button is clicked.
     * @param {Event} event  Triggering mouse event.
     */
    async _onCancelPlacement(event) {
        await this._finishPlacement(event);
        game.user._onUpdateTokenTargets([]);
        this.#events.reject();
    }
}

export class PlaceCastShape {
    static async evaluateFormula(string, Object) {
        return await utilitiesManager.evaluateFormulaValue(string, Object.getRollData());
    }

    /**
     *
     * Place a cast shame
     *
     * @param {*} sourceActor
     * @param {*} sourceAction
     */
    static async placeCastShape(sourceActor, sourceAction) {
        const sourceToken = sourceActor.getToken().object;
        const templateData = {
            t: null,
            x: 0,
            y: 0,
            distance: 0,
            fillColor: sourceAction.castShape.properties?.inRangeColor ?? '#d4ff33',
            flags: {
                ars: {
                    spellrange: 0,
                    actorOrigin_x: 0,
                    actorOrigin_y: 0,
                    orientCenter: false,
                    inRangeColor: sourceAction.castShape.properties.inRangeColor,
                    outOfRangeColor: sourceAction.castShape.properties.outOfRangeColor,
                    targetShapeSelection: sourceAction.castShape.selection?.type,
                },
            },
        };
        // Try catch if there is some condition that creates an actor without x,y co-ords.
        try {
            templateData.flags.ars.actorOrigin_x = Number(
                sourceToken.document.x + (sourceToken.document.width * canvas.grid.sizeX) / 2
            );
        } catch (err) {
            console.log('Actor origin missing', err);
        }
        try {
            templateData.flags.ars.actorOrigin_y = Number(
                sourceToken.document.y + (sourceToken.document.height * canvas.grid.sizeX) / 2
            );
        } catch (err) {
            console.log('Actor origin missing', err);
        }

        switch (sourceAction.castShape.shape.type) {
            case 'circle':
                let circleRadius = await PlaceCastShape.evaluateFormula(
                    sourceAction.castShape.properties.radius.formula,
                    sourceActor
                );
                let circlecastRange = await PlaceCastShape.evaluateFormula(
                    sourceAction.castShape.properties.range.formula,
                    sourceActor
                );
                templateData.t = 'circle';
                templateData.distance = circleRadius;
                templateData.flags.ars.spellrange = circlecastRange;
                break;

            case 'ray':
                let rayLength = await PlaceCastShape.evaluateFormula(
                    sourceAction.castShape.properties.length.formula,
                    sourceActor
                );
                let rayWidth = await PlaceCastShape.evaluateFormula(
                    sourceAction.castShape.properties?.width?.formula ?? 10,
                    sourceActor
                );
                let raycastRange = await PlaceCastShape.evaluateFormula(
                    sourceAction.castShape.properties.range.formula,
                    sourceActor
                );
                templateData.t = 'ray';
                templateData.distance = rayLength;
                templateData.width = rayWidth;
                templateData.flags.ars.spellrange = raycastRange;
                break;

            case 'ray2': // used for creating a rectangle that rotates around the middle cursor
                let ray2Length = await PlaceCastShape.evaluateFormula(
                    sourceAction.castShape.properties.length.formula,
                    sourceActor
                );
                let ray2Width = await PlaceCastShape.evaluateFormula(
                    sourceAction.castShape.properties?.width?.formula ?? 10,
                    sourceActor
                );
                let ray2castRange = await PlaceCastShape.evaluateFormula(
                    sourceAction.castShape.properties.range.formula,
                    sourceActor
                );
                templateData.t = 'ray';
                templateData.distance = ray2Length;
                templateData.width = ray2Width;
                templateData.flags.ars.spellrange = ray2castRange;
                templateData.flags.ars.orientCenter = true;
                break;

            case 'rectangle':
                let rectangleLength = await PlaceCastShape.evaluateFormula(
                    sourceAction.castShape.properties.length.formula,
                    sourceActor
                );
                let rectangleWidth = await PlaceCastShape.evaluateFormula(
                    sourceAction.castShape.properties?.width?.formula ?? 10,
                    sourceActor
                );
                let rectanglecastRange = await PlaceCastShape.evaluateFormula(
                    sourceAction.castShape.properties.range.formula,
                    sourceActor
                );
                templateData.t = 'rect';
                templateData.distance = Math.sqrt(rectangleWidth * rectangleWidth + rectangleLength * rectangleLength);
                templateData.flags.ars.spellrange = rectanglecastRange;
                try {
                    templateData.direction = (Math.atan(rectangleWidth / rectangleLength) * 180) / Math.PI;
                } catch (err) {
                    console.log('Place Cast shape error in calculation for direction angle');
                    templateData.direction = 90;
                }
                break;

            case 'cone':
                let coneAngle = 0;
                let coneLength = await PlaceCastShape.evaluateFormula(
                    sourceAction.castShape.properties.length.formula,
                    sourceActor
                );

                if (sourceAction.castShape.coneShape?.type == 'angle') {
                    coneAngle = await PlaceCastShape.evaluateFormula(
                        sourceAction.castShape.properties.angle?.formula ?? 20,
                        sourceActor
                    );
                } else {
                    let conewidth = await PlaceCastShape.evaluateFormula(
                        sourceAction.castShape.properties.width?.formula ?? 10,
                        sourceActor
                    );
                    // conewidth = conewidth * coneLength; // Apply ratio of Y width per X length - Only needed if the width is a ratio dependant on Length.
                    // Normal behavior is to have width or length scale independently, such as with "Cone of Cold"
                    coneAngle = (2 * Math.atan(conewidth / 2 / coneLength) * 180) / Math.PI;
                }

                let conecastRange = await PlaceCastShape.evaluateFormula(
                    sourceAction.castShape.properties.range.formula,
                    sourceActor
                );
                templateData.t = 'cone';
                templateData.distance = coneLength;
                templateData.angle = coneAngle;
                templateData.flags.ars.spellrange = conecastRange;
                break;

            case 'default':
                console.log('No selected shape');
                break;
        }
        let templates;
        try {
            templates = await AbilityTemplate.fromItem(sourceToken, templateData)?.drawPreview();
        } catch (err) {
            console.log(err);
        }
    }
}
