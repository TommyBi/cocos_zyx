window.__require = function e(t, n, r) {
  function s(o, u) {
    if (!n[o]) {
      if (!t[o]) {
        var b = o.split("/");
        b = b[b.length - 1];
        if (!t[b]) {
          var a = "function" == typeof __require && __require;
          if (!u && a) return a(b, !0);
          if (i) return i(b, !0);
          throw new Error("Cannot find module '" + o + "'");
        }
        o = b;
      }
      var f = n[o] = {
        exports: {}
      };
      t[o][0].call(f.exports, function(e) {
        var n = t[o][1][e];
        return s(n || e);
      }, f, f.exports, e, t, n, r);
    }
    return n[o].exports;
  }
  var i = "function" == typeof __require && __require;
  for (var o = 0; o < r.length; o++) s(r[o]);
  return s;
}({
  FootprintsArtwork: [ function(require, module, exports) {
    "use strict";
    cc._RF.push(module, "b8193ItzB1I8LniKQX3au/9", "FootprintsArtwork");
    "use strict";
    Object.defineProperty(exports, "__esModule", {
      value: true
    });
    exports.fade = exports.FootprintsArtwork = void 0;
    var AssetLoader_1 = require("../../script/manager/AssetLoader");
    var CloudService_1 = require("../../script/manager/CloudService");
    function urlFor(root, file) {
      if (!/^[\w-]+\.[0-9a-f]{16}\.(png|jpg)$/.test(file)) throw new Error("\u8db3\u8ff9\u8d44\u6e90\u6587\u4ef6\u540d\u65e0\u6548");
      if (root.startsWith("https://cdn.tcjstory.cn/cocos-zyx/footprints/v4/")) return root + "/" + file;
      if (!/^\/footprints\/art\/v4\/[a-z0-9-]+$/.test(root)) throw new Error("\u8db3\u8ff9\u8d44\u6e90\u76ee\u5f55\u65e0\u6548");
      var api = CloudService_1.getApiBase();
      var origin = api.startsWith("http://127.0.0.1:8080/") && "undefined" !== typeof location ? location.origin + "/v1/cocos-zyx" : api;
      return origin + root + "/" + file;
    }
    var cityTextures = new Map();
    function loadCutout(url) {
      return new Promise(function(resolve, reject) {
        var options = {
          ext: ".png",
          preset: "remote",
          __isNative__: true,
          __premultiplyAlpha__: true
        };
        cc.assetManager.loadAny({
          url: url
        }, options, function(error, image) {
          if (error || !image) {
            reject(error || new Error("\u8db3\u8ff9\u900f\u660e\u7d20\u6750\u52a0\u8f7d\u5931\u8d25\uff1a" + url));
            return;
          }
          var texture = new cc.Texture2D();
          texture.name = url;
          texture.setPremultiplyAlpha(true);
          var onLoad = function() {
            texture.packable = false;
            resolve(texture);
          };
          texture.once("load", onLoad);
          try {
            texture.initWithElement(image);
          } catch (uploadError) {
            texture.off("load", onLoad);
            texture.destroy();
            reject(uploadError);
          }
        });
      });
    }
    function retainTexture(url) {
      var entry = cityTextures.get(url);
      var cutout = url.endsWith(".png");
      if (!entry) {
        var ready = cutout ? loadCutout(url) : AssetLoader_1.loadRemoteTexture(url).then(function(texture) {
          texture.addRef();
          texture.packable = false;
          return texture;
        });
        entry = {
          ready: ready,
          owners: 0
        };
        cityTextures.set(url, entry);
        var loading_1 = entry;
        void ready.catch(function() {
          cityTextures.get(url) === loading_1 && cityTextures.delete(url);
        });
      }
      entry.owners++;
      var lease = entry;
      return {
        ready: lease.ready,
        release: function() {
          if (--lease.owners > 0) return;
          void lease.ready.then(function(texture) {
            if (lease.owners || cityTextures.get(url) !== lease) return;
            cityTextures.delete(url);
            cutout ? texture.destroy() : texture.decRef();
          }, function() {});
        }
      };
    }
    var FootprintsArtwork = function() {
      function FootprintsArtwork(root) {
        this.root = root;
        this.pending = new Map();
        this.leases = new Set();
        this.sprites = [];
        this.waiting = [];
        this.active = 0;
        this.disposed = false;
      }
      FootprintsArtwork.prototype.load = function(file) {
        var _this = this;
        if (this.disposed) return Promise.reject(new Error("\u8db3\u8ff9\u753b\u9762\u5df2\u5173\u95ed"));
        if (this.pending.has(file)) return this.pending.get(file);
        var url = urlFor(this.root, file);
        var request = new Promise(function(resolve, reject) {
          _this.waiting.push({
            cancel: function() {
              return reject(new Error("\u8db3\u8ff9\u753b\u9762\u5df2\u5173\u95ed"));
            },
            start: function() {
              _this.active++;
              var _a = retainTexture(url), ready = _a.ready, release = _a.release;
              _this.leases.add(release);
              ready.then(function(texture) {
                if (_this.disposed) {
                  reject(new Error("\u8db3\u8ff9\u753b\u9762\u5df2\u5173\u95ed"));
                  return;
                }
                resolve(texture);
              }, function(error) {
                _this.leases.delete(release) && release();
                reject(error);
              }).finally(function() {
                _this.active--;
                _this.pump();
              });
            }
          });
        }).catch(function(error) {
          _this.pending.delete(file);
          throw error;
        });
        this.pending.set(file, request);
        this.pump();
        return request;
      };
      FootprintsArtwork.prototype.pump = function() {
        while (!this.disposed && this.active < 3 && this.waiting.length) this.waiting.shift().start();
      };
      FootprintsArtwork.prototype.picture = function(parent, name, texture, width, height, crop) {
        var node = new cc.Node(name);
        parent.addChild(node);
        var sprite = node.addComponent(cc.Sprite);
        sprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
        var frame = new cc.SpriteFrame(texture, crop);
        if (texture.hasPremultipliedAlpha()) {
          sprite.srcBlendFactor = cc.macro.BlendFactor.ONE;
          sprite.dstBlendFactor = cc.macro.BlendFactor.ONE_MINUS_SRC_ALPHA;
        }
        sprite.spriteFrame = frame;
        node.setContentSize(width, height);
        this.sprites.push({
          sprite: sprite,
          frame: frame
        });
        return node;
      };
      FootprintsArtwork.prototype.slice = function(parent, name, texture, slice, width, height) {
        var node = this.picture(parent, name, texture, slice.width, slice.height);
        node.setPosition(slice.x + slice.width / 2 - width / 2, height / 2 - slice.y - slice.height / 2);
        return node;
      };
      FootprintsArtwork.prototype.dispose = function() {
        if (this.disposed) return;
        this.disposed = true;
        this.waiting.splice(0).forEach(function(item) {
          return item.cancel();
        });
        this.sprites.splice(0).forEach(function(_a) {
          var sprite = _a.sprite, frame = _a.frame;
          cc.isValid(sprite, true) && (sprite.spriteFrame = null);
          frame.destroy();
        });
        this.leases.forEach(function(release) {
          return release();
        });
        this.leases.clear();
        this.pending.clear();
      };
      return FootprintsArtwork;
    }();
    exports.FootprintsArtwork = FootprintsArtwork;
    var gradient;
    function fade(parent, width, height, x, y, color, direction, opacity) {
      if (!gradient) {
        var rows = 128;
        var pixels = new Uint8Array(2 * rows * 4);
        pixels.fill(255);
        for (var y_1 = 0; y_1 < rows; y_1++) {
          var alpha = Math.round(255 * Math.pow(1 - y_1 / (rows - 1), 1.8));
          pixels[8 * y_1 + 3] = pixels[8 * y_1 + 7] = alpha;
        }
        var texture = new cc.Texture2D();
        texture.initWithData(pixels, cc.Texture2D.PixelFormat.RGBA8888, 2, rows);
        texture._packable = false;
        gradient = new cc.SpriteFrame(texture);
        gradient.addRef();
      }
      var node = new cc.Node("footprintsFade");
      parent.addChild(node);
      node.setPosition(x, y);
      var sprite = node.addComponent(cc.Sprite);
      sprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
      sprite.spriteFrame = gradient;
      var horizontal = "left" === direction || "right" === direction;
      node.setContentSize(horizontal ? height : width, horizontal ? width : height);
      node.angle = "right" === direction ? 90 : "left" === direction ? -90 : "up" === direction ? 180 : 0;
      node.color = color;
      node.opacity = opacity;
      return node;
    }
    exports.fade = fade;
    cc._RF.pop();
  }, {
    "../../script/manager/AssetLoader": void 0,
    "../../script/manager/CloudService": void 0
  } ],
  FootprintsCityShare: [ function(require, module, exports) {
    "use strict";
    cc._RF.push(module, "27359o5X8VAH7hTSoKMKrHO", "FootprintsCityShare");
    "use strict";
    var __awaiter = this && this.__awaiter || function(thisArg, _arguments, P, generator) {
      function adopt(value) {
        return value instanceof P ? value : new P(function(resolve) {
          resolve(value);
        });
      }
      return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) {
          try {
            step(generator.next(value));
          } catch (e) {
            reject(e);
          }
        }
        function rejected(value) {
          try {
            step(generator["throw"](value));
          } catch (e) {
            reject(e);
          }
        }
        function step(result) {
          result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
        }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
      });
    };
    var __generator = this && this.__generator || function(thisArg, body) {
      var _ = {
        label: 0,
        sent: function() {
          if (1 & t[0]) throw t[1];
          return t[1];
        },
        trys: [],
        ops: []
      }, f, y, t, g;
      return g = {
        next: verb(0),
        throw: verb(1),
        return: verb(2)
      }, "function" === typeof Symbol && (g[Symbol.iterator] = function() {
        return this;
      }), g;
      function verb(n) {
        return function(v) {
          return step([ n, v ]);
        };
      }
      function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (_) try {
          if (f = 1, y && (t = 2 & op[0] ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 
          0) : y.next) && !(t = t.call(y, op[1])).done) return t;
          (y = 0, t) && (op = [ 2 & op[0], t.value ]);
          switch (op[0]) {
           case 0:
           case 1:
            t = op;
            break;

           case 4:
            _.label++;
            return {
              value: op[1],
              done: false
            };

           case 5:
            _.label++;
            y = op[1];
            op = [ 0 ];
            continue;

           case 7:
            op = _.ops.pop();
            _.trys.pop();
            continue;

           default:
            if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (6 === op[0] || 2 === op[0])) {
              _ = 0;
              continue;
            }
            if (3 === op[0] && (!t || op[1] > t[0] && op[1] < t[3])) {
              _.label = op[1];
              break;
            }
            if (6 === op[0] && _.label < t[1]) {
              _.label = t[1];
              t = op;
              break;
            }
            if (t && _.label < t[2]) {
              _.label = t[2];
              _.ops.push(op);
              break;
            }
            t[2] && _.ops.pop();
            _.trys.pop();
            continue;
          }
          op = body.call(thisArg, _);
        } catch (e) {
          op = [ 6, e ];
          y = 0;
        } finally {
          f = t = 0;
        }
        if (5 & op[0]) throw op[1];
        return {
          value: op[0] ? op[1] : void 0,
          done: true
        };
      }
    };
    Object.defineProperty(exports, "__esModule", {
      value: true
    });
    exports.showCitySharePreview = exports.createCityShareCard = void 0;
    var PlatformAdapter_1 = require("../../script/manager/PlatformAdapter");
    var width = 500;
    var height = 400;
    var quality = .87;
    function capture(parent, art, focus) {
      if (cc.game.renderType !== cc.game.RENDER_TYPE_WEBGL || !art.activeInHierarchy) throw new Error("\u57ce\u5e02\u573a\u666f\u5c1a\u672a\u51c6\u5907\u597d");
      var bounds = art.getContentSize();
      var cropHeight = Math.min(bounds.height, bounds.width * height / width);
      var half = cropHeight / 2;
      var fromTop = Math.max(half, Math.min(bounds.height - half, bounds.height * focus));
      var center = art.convertToWorldSpaceAR(cc.v2(0, bounds.height / 2 - fromTop));
      var edge = art.convertToWorldSpaceAR(cc.v2(0, bounds.height / 2 - fromTop + half));
      var position = parent.convertToNodeSpaceAR(center);
      var captureNode = new cc.Node("footprintsShareCamera");
      var texture = new cc.RenderTexture();
      parent.addChild(captureNode);
      var camera = captureNode.addComponent(cc.Camera);
      camera.enabled = false;
      try {
        texture.initWithSize(width, height);
        camera.alignWithScreen = false;
        camera.ortho = true;
        camera.orthoSize = Math.hypot(edge.x - center.x, edge.y - center.y);
        camera.farClip = 2048;
        camera.backgroundColor = cc.color(34, 33, 51, 0);
        camera.clearFlags = cc.Camera.ClearFlags.COLOR;
        camera.targetTexture = texture;
        captureNode.setPosition(position.x, position.y, 1024);
        camera.render(art);
        var pixels = texture.readPixels();
        if (!(null === pixels || void 0 === pixels ? void 0 : pixels[4 * (width * (height / 2) + width / 2) + 3])) throw new Error("\u57ce\u5e02\u573a\u666f\u53d6\u6837\u5931\u8d25");
        return pixels;
      } finally {
        camera.targetTexture = null;
        captureNode.removeFromParent();
        captureNode.destroy();
        texture.destroy();
      }
    }
    function paint(context, pixels, caption) {
      var image = context.createImageData(width, height);
      var stride = 4 * width;
      for (var row = 0; row < height; row++) {
        var source = (height - 1 - row) * stride;
        image.data.set(pixels.subarray(source, source + stride), row * stride);
      }
      context.putImageData(image, 0, 0);
      var margin = 29;
      var available = width - 2 * margin;
      var lines = [];
      var fontSize = 37;
      context.font = "bold " + fontSize + "px serif";
      caption.split("\n").forEach(function(paragraph) {
        var line = "";
        for (var _i = 0, _a = Array.from(paragraph); _i < _a.length; _i++) {
          var glyph = _a[_i];
          if (line && context.measureText(line + glyph).width > available) {
            lines.push(line);
            line = "";
          }
          line += glyph;
        }
        lines.push(line);
      });
      var leading = 47;
      var textBottom = height - 29;
      var textTop = textBottom - (lines.length - 1) * leading;
      var fadeTop = Math.max(0, textTop - 114);
      var veil = context.createLinearGradient(0, fadeTop, 0, height);
      veil.addColorStop(0, "rgba(28, 29, 48, 0)");
      veil.addColorStop(.42, "rgba(28, 29, 48, .30)");
      veil.addColorStop(.77, "rgba(28, 29, 48, .77)");
      veil.addColorStop(1, "rgba(28, 29, 48, .89)");
      context.fillStyle = veil;
      context.fillRect(0, fadeTop, width, height - fadeTop);
      context.textBaseline = "alphabetic";
      context.fillStyle = "#fff0d3";
      context.shadowColor = "rgba(25, 23, 42, .65)";
      context.shadowOffsetY = 2;
      context.shadowBlur = 5;
      lines.forEach(function(line, index) {
        return context.fillText(line, margin, textTop + index * leading);
      });
    }
    function createCityShareCard(parent, art, caption, focus) {
      void 0 === focus && (focus = .5);
      return __awaiter(this, void 0, Promise, function() {
        var pixels, wxApi, nativeCanvas, canvas, context;
        return __generator(this, function(_a) {
          switch (_a.label) {
           case 0:
            pixels = capture(parent, art, Number.isFinite(focus) ? focus : .5);
            wxApi = PlatformAdapter_1.getWxApi();
            nativeCanvas = "function" === typeof (null === wxApi || void 0 === wxApi ? void 0 : wxApi.createCanvas) ? wxApi.createCanvas() : null;
            canvas = nativeCanvas || "undefined" !== typeof document && document.createElement("canvas");
            if (!canvas || canvas === cc.game.canvas) throw new Error("\u5206\u4eab\u753b\u5e03\u521b\u5efa\u5931\u8d25");
            canvas.width = width;
            canvas.height = height;
            _a.label = 1;

           case 1:
            _a.trys.push([ 1, , 3, 4 ]);
            context = canvas.getContext("2d");
            if (!context) throw new Error("\u5206\u4eab\u753b\u5e03\u65e0\u6cd5\u7ed8\u5236");
            paint(context, pixels, caption);
            if (!nativeCanvas) return [ 2, canvas.toDataURL("image/jpeg", quality) ];
            return [ 4, new Promise(function(resolve, reject) {
              canvas.toTempFilePath({
                width: width,
                height: height,
                destWidth: width,
                destHeight: height,
                fileType: "jpg",
                quality: quality,
                success: function(result) {
                  return (null === result || void 0 === result ? void 0 : result.tempFilePath) ? resolve(result.tempFilePath) : reject(new Error("\u5206\u4eab\u5361\u7247\u5bfc\u51fa\u5931\u8d25"));
                },
                fail: function(error) {
                  return reject(new Error((null === error || void 0 === error ? void 0 : error.errMsg) || "\u5206\u4eab\u5361\u7247\u5bfc\u51fa\u5931\u8d25"));
                }
              });
            }) ];

           case 2:
            return [ 2, _a.sent() ];

           case 3:
            canvas.width = 1;
            canvas.height = 1;
            return [ 7 ];

           case 4:
            return [ 2 ];
          }
        });
      });
    }
    exports.createCityShareCard = createCityShareCard;
    function showCitySharePreview(imageUrl, caption, cityName, onClose) {
      var dialog = document.createElement("dialog");
      dialog.id = "footprintsSharePreview";
      dialog.setAttribute("aria-label", "\u57ce\u5e02\u5206\u4eab\u9884\u89c8");
      dialog.style.cssText = "box-sizing:border-box;width:min(420px,calc(100vw - 32px));max-height:90vh;padding:16px;border:0;border-radius:16px;background:#f9f0e0;color:#463935;font:16px PingFang SC,sans-serif";
      var image = document.createElement("img");
      image.src = imageUrl;
      image.alt = cityName + "\u5206\u4eab\u56fe";
      image.width = width;
      image.height = height;
      image.style.cssText = "display:block;width:100%;height:auto;border-radius:10px";
      var title = document.createElement("p");
      title.textContent = caption;
      title.style.cssText = "margin:12px 0;text-align:center;font-weight:600";
      var controls = document.createElement("div");
      controls.style.cssText = "display:flex;justify-content:center;gap:10px";
      var save = document.createElement("a");
      save.href = imageUrl;
      save.download = cityName + "-\u8db3\u8ff9.jpg";
      save.textContent = "\u4fdd\u5b58\u56fe\u7247";
      var close = document.createElement("button");
      close.type = "button";
      close.textContent = "\u5173\u95ed";
      var buttonStyle = "padding:8px 16px;border:0;border-radius:10px;color:#2a5040;font:inherit;text-decoration:none;cursor:pointer";
      save.style.cssText = buttonStyle + ";background:#c7dcbf";
      close.style.cssText = buttonStyle + ";background:#eadfc9";
      var dismiss = function() {
        dialog.remove();
        onClose();
      };
      close.addEventListener("click", function() {
        return dialog.close();
      });
      dialog.addEventListener("close", dismiss, {
        once: true
      });
      controls.append(save, close);
      dialog.append(image, title, controls);
      document.body.appendChild(dialog);
      try {
        dialog.showModal();
      } catch (error) {
        dismiss();
        throw error;
      }
      return dismiss;
    }
    exports.showCitySharePreview = showCitySharePreview;
    cc._RF.pop();
  }, {
    "../../script/manager/PlatformAdapter": void 0
  } ],
  FootprintsCompletion: [ function(require, module, exports) {
    "use strict";
    cc._RF.push(module, "01a1cf0rNZFKIL7jP6QnJG7", "FootprintsCompletion");
    "use strict";
    Object.defineProperty(exports, "__esModule", {
      value: true
    });
    exports.FootprintsCompletion = exports.completionFooter = void 0;
    var AssetLoader_1 = require("../../script/manager/AssetLoader");
    var UIManager_1 = require("../../script/manager/UIManager");
    var FootprintsSceneGlass_1 = require("./FootprintsSceneGlass");
    var sceneHoldSeconds = .5;
    var fadeOutSeconds = .3;
    var returnSeconds = 1.5;
    var printInterval = .09;
    var glyphFadeSeconds = .22;
    var quoteHoldSeconds = 1;
    var flightSeconds = 2;
    var columnWidth = 38;
    var lineHeight = 48;
    var buttonWidth = 177;
    var buttonHeight = 65;
    var buttonGap = 12;
    var cream = new cc.Color(255, 240, 210);
    var unit = function(value) {
      return Math.max(0, Math.min(1, value));
    };
    function completionFooter(area, hasNext) {
      var width = Math.min(buttonWidth, .54 * area.side);
      var glassDepth = Math.max(133, .116 * area.height);
      var textY = area.bottom + Math.max(hasNext ? 77 : 38, glassDepth / 2);
      var pitch = hasNext ? (buttonHeight + buttonGap) / 2 : 0;
      return {
        buttonWidth: width,
        buttonHeight: buttonHeight,
        buttonX: area.side - width / 2,
        continueY: textY + pitch,
        shareY: textY - pitch,
        textWidth: 2 * area.side - width - 20,
        textX: -(width + 20) / 2,
        textY: textY
      };
    }
    exports.completionFooter = completionFooter;
    var FootprintsCompletion = function() {
      function FootprintsCompletion(parent, scene, copy, decorations, hasNext, animate) {
        var _this = this;
        var _a;
        this.scene = scene;
        this.decorations = decorations;
        this.hasNext = hasNext;
        this.letters = [];
        this.starts = [];
        this.elapsed = 0;
        this.node = new cc.Node("footprintsCompletionQuote");
        parent.addChild(this.node);
        this.node.zIndex = 8;
        var lines = copy.split("\n").map(function(line) {
          return Array.from(line);
        });
        var font = AssetLoader_1.getTTFFont("home", AssetLoader_1.ASSET_PATHS.home.leaderboardBodyFont);
        var lineCount = lines.length;
        var longest = Math.max.apply(Math, lines.map(function(line) {
          return line.length;
        }));
        this.node.setContentSize(longest * columnWidth, lineCount * lineHeight);
        lines.forEach(function(line, row) {
          row && _this.addLetter("\n", 0, 0, font);
          line.forEach(function(letter, column) {
            return _this.addLetter(letter, (column - (line.length - 1) / 2) * columnWidth, ((lineCount - 1) / 2 - row) * lineHeight, font);
          });
        });
        var waveStart = sceneHoldSeconds;
        decorations.forEach(function(_, index) {
          _this.starts.push(waveStart);
          index % 3 === 2 && (waveStart += Math.max(100, 400 - 50 * Math.floor(index / 3)) / 1e3);
        });
        this.returnAt = (null !== (_a = this.starts[this.starts.length - 1]) && void 0 !== _a ? _a : sceneHoldSeconds) + fadeOutSeconds + .16;
        this.printAt = this.returnAt + returnSeconds;
        this.flightAt = this.printAt + Math.max(0, this.letters.length - 1) * printInterval + glyphFadeSeconds + quoteHoldSeconds;
        this.endAt = this.flightAt + flightSeconds;
        this.elapsed = animate ? 0 : this.endAt;
        this.updateLetters();
      }
      FootprintsCompletion.prototype.addLetter = function(text, x, y, font) {
        var label = UIManager_1.uimanager.createLabel(this.node, "", x, y, 37, cream, columnWidth + 12, lineHeight);
        label.node.opacity = 0;
        label.node.color = cream;
        label.enableWrapText = false;
        font && (label.font = font);
        label.useSystemFont = !font;
        var outline = label.node.addComponent(cc.LabelOutline);
        outline.color = new cc.Color(32, 29, 45, 178);
        outline.width = 1.6;
        var shadow = label.node.addComponent(cc.LabelShadow);
        shadow.color = new cc.Color(30, 28, 44, 200);
        shadow.offset = cc.v2(0, -2);
        shadow.blur = 4;
        this.letters.push({
          text: text,
          label: label
        });
      };
      FootprintsCompletion.prototype.advance = function(dt, area) {
        var _this = this;
        this.elapsed = Math.min(this.endAt, this.elapsed + dt);
        var returning = this.elapsed >= this.returnAt;
        var returnAlpha = unit((this.elapsed - this.returnAt) / returnSeconds);
        if (this.decorations.length) {
          this.decorations.forEach(function(node, index) {
            node.opacity = 255 * (returning ? cc.easing.sineInOut(returnAlpha) : 1 - unit((_this.elapsed - _this.starts[index]) / fadeOutSeconds));
          });
          1 === returnAlpha && (this.decorations.length = 0);
        }
        this.updateLetters();
        this.layout(area);
        return this.elapsed === this.endAt;
      };
      FootprintsCompletion.prototype.updateLetters = function() {
        var _this = this;
        this.letters.forEach(function(_a, index) {
          var text = _a.text, label = _a.label;
          var alpha = unit((_this.elapsed - _this.printAt - index * printInterval) / glyphFadeSeconds);
          alpha > 0 && !label.string && (label.string = text);
          label.node.opacity = 255 * alpha;
        });
      };
      FootprintsCompletion.prototype.layout = function(area) {
        var view = completionFooter(area, this.hasNext);
        var flight = cc.easing.cubicInOut(unit((this.elapsed - this.flightAt) / flightSeconds));
        var startScale = Math.min(1, (area.width - 76) / this.node.width);
        var finalScale = Math.min(.92, view.textWidth / this.node.width);
        this.node.setPosition(area.x + view.textX * flight, area.y + view.textY * flight);
        this.node.setScale(startScale + (finalScale - startScale) * flight);
        this.layoutGlass(area, startScale);
      };
      FootprintsCompletion.prototype.layoutGlass = function(area, scale) {
        if (this.elapsed < this.printAt || this.elapsed >= this.flightAt) {
          this.dispose();
          return;
        }
        var width = this.node.width * scale + 44;
        var height = this.node.height * scale + 34;
        var layout = [ area.x, area.y, width, height ].join(":");
        if (!this.glass || this.glassLayout !== layout) {
          this.dispose();
          this.glass = FootprintsSceneGlass_1.createSceneGlass(this.node.parent, this.scene, area.x, area.y, width, height, "completion");
          this.glass.node.zIndex = 7;
          this.glassLayout = layout;
        }
        this.glass.node.opacity = 255 * Math.min(unit((this.elapsed - this.printAt) / .12), unit((this.flightAt - this.elapsed) / .17));
      };
      FootprintsCompletion.prototype.dispose = function() {
        var _a;
        null === (_a = this.glass) || void 0 === _a ? void 0 : _a.dispose();
        this.glass = null;
      };
      return FootprintsCompletion;
    }();
    exports.FootprintsCompletion = FootprintsCompletion;
    cc._RF.pop();
  }, {
    "../../script/manager/AssetLoader": void 0,
    "../../script/manager/UIManager": void 0,
    "./FootprintsSceneGlass": "FootprintsSceneGlass"
  } ],
  FootprintsEntry: [ function(require, module, exports) {
    "use strict";
    cc._RF.push(module, "b95e5xD0WBDZr7d3CNv7+3V", "FootprintsEntry");
    "use strict";
    var __extends = this && this.__extends || function() {
      var extendStatics = function(d, b) {
        extendStatics = Object.setPrototypeOf || {
          __proto__: []
        } instanceof Array && function(d, b) {
          d.__proto__ = b;
        } || function(d, b) {
          for (var p in b) Object.prototype.hasOwnProperty.call(b, p) && (d[p] = b[p]);
        };
        return extendStatics(d, b);
      };
      return function(d, b) {
        extendStatics(d, b);
        function __() {
          this.constructor = d;
        }
        d.prototype = null === b ? Object.create(b) : (__.prototype = b.prototype, new __());
      };
    }();
    var __decorate = this && this.__decorate || function(decorators, target, key, desc) {
      var c = arguments.length, r = c < 3 ? target : null === desc ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
      if ("object" === typeof Reflect && "function" === typeof Reflect.decorate) r = Reflect.decorate(decorators, target, key, desc); else for (var i = decorators.length - 1; i >= 0; i--) (d = decorators[i]) && (r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r);
      return c > 3 && r && Object.defineProperty(target, key, r), r;
    };
    var __awaiter = this && this.__awaiter || function(thisArg, _arguments, P, generator) {
      function adopt(value) {
        return value instanceof P ? value : new P(function(resolve) {
          resolve(value);
        });
      }
      return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) {
          try {
            step(generator.next(value));
          } catch (e) {
            reject(e);
          }
        }
        function rejected(value) {
          try {
            step(generator["throw"](value));
          } catch (e) {
            reject(e);
          }
        }
        function step(result) {
          result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
        }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
      });
    };
    var __generator = this && this.__generator || function(thisArg, body) {
      var _ = {
        label: 0,
        sent: function() {
          if (1 & t[0]) throw t[1];
          return t[1];
        },
        trys: [],
        ops: []
      }, f, y, t, g;
      return g = {
        next: verb(0),
        throw: verb(1),
        return: verb(2)
      }, "function" === typeof Symbol && (g[Symbol.iterator] = function() {
        return this;
      }), g;
      function verb(n) {
        return function(v) {
          return step([ n, v ]);
        };
      }
      function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (_) try {
          if (f = 1, y && (t = 2 & op[0] ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 
          0) : y.next) && !(t = t.call(y, op[1])).done) return t;
          (y = 0, t) && (op = [ 2 & op[0], t.value ]);
          switch (op[0]) {
           case 0:
           case 1:
            t = op;
            break;

           case 4:
            _.label++;
            return {
              value: op[1],
              done: false
            };

           case 5:
            _.label++;
            y = op[1];
            op = [ 0 ];
            continue;

           case 7:
            op = _.ops.pop();
            _.trys.pop();
            continue;

           default:
            if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (6 === op[0] || 2 === op[0])) {
              _ = 0;
              continue;
            }
            if (3 === op[0] && (!t || op[1] > t[0] && op[1] < t[3])) {
              _.label = op[1];
              break;
            }
            if (6 === op[0] && _.label < t[1]) {
              _.label = t[1];
              t = op;
              break;
            }
            if (t && _.label < t[2]) {
              _.label = t[2];
              _.ops.push(op);
              break;
            }
            t[2] && _.ops.pop();
            _.trys.pop();
            continue;
          }
          op = body.call(thisArg, _);
        } catch (e) {
          op = [ 6, e ];
          y = 0;
        } finally {
          f = t = 0;
        }
        if (5 & op[0]) throw op[1];
        return {
          value: op[0] ? op[1] : void 0,
          done: true
        };
      }
    };
    var __spreadArrays = this && this.__spreadArrays || function() {
      for (var s = 0, i = 0, il = arguments.length; i < il; i++) s += arguments[i].length;
      for (var r = Array(s), k = 0, i = 0; i < il; i++) for (var a = arguments[i], j = 0, jl = a.length; j < jl; j++, 
      k++) r[k] = a[j];
      return r;
    };
    Object.defineProperty(exports, "__esModule", {
      value: true
    });
    exports.createFootprintsEntry = exports.FOOTPRINTS_ENTRY_HEIGHT = void 0;
    var CloudService_1 = require("../../script/manager/CloudService");
    var UIManager_1 = require("../../script/manager/UIManager");
    var FootprintsArtwork_1 = require("./FootprintsArtwork");
    var ccclass = cc._decorator.ccclass;
    exports.FOOTPRINTS_ENTRY_HEIGHT = 328;
    var mistBlue = new cc.Color(132, 158, 168);
    var slateBlue = new cc.Color(40, 62, 76);
    var paper = new cc.Color(237, 242, 241);
    var lettering = new cc.Color(253, 250, 241);
    var entryRadius = 34;
    var windowInset = 12;
    var panX = 16;
    var panY = 7;
    var tintTexture;
    var windowStencil;
    function roundedWindowStencil(width, height) {
      if (windowStencil) return windowStencil;
      var cols = 256, rows = 128;
      var radius = entryRadius - windowInset;
      var pixels = new Uint8Array(cols * rows * 4);
      pixels.fill(255);
      for (var y = 0; y < rows; y++) for (var x = 0; x < cols; x++) {
        var dx = Math.max(0, Math.abs((x + .5) / cols - .5) * width - width / 2 + radius);
        var dy = Math.max(0, Math.abs((y + .5) / rows - .5) * height - height / 2 + radius);
        pixels[4 * (y * cols + x) + 3] = Math.min(255, Math.max(0, 127.5 * (radius + 1 - Math.hypot(dx, dy))));
      }
      var texture = new cc.Texture2D();
      texture.initWithData(pixels, cc.Texture2D.PixelFormat.RGBA8888, cols, rows);
      texture.packable = false;
      windowStencil = new cc.SpriteFrame(texture);
      windowStencil.addRef();
      return windowStencil;
    }
    var FootprintsEntryArt = function(_super) {
      __extends(FootprintsEntryArt, _super);
      function FootprintsEntryArt() {
        var _this = null !== _super && _super.apply(this, arguments) || this;
        _this.preview = null;
        _this.drift = null;
        _this.tint = null;
        _this.scope = null;
        _this.loading = null;
        _this.generation = 0;
        _this.signature = "";
        return _this;
      }
      FootprintsEntryArt.prototype.refresh = function(ready) {
        return __awaiter(this, void 0, Promise, function() {
          var id, glimpse_1, signature, owner_1, _a, base, layers_1, width, height, clip, mask, art_1, tint, veilHeight, _1, _2;
          return __generator(this, function(_b) {
            switch (_b.label) {
             case 0:
              id = ++this.generation;
              _b.label = 1;

             case 1:
              _b.trys.push([ 1, 9, , 10 ]);
              return [ 4, ready() ];

             case 2:
              _b.sent();
              if (!this.alive(id)) return [ 2 ];
              return [ 4, CloudService_1.cloudService.getFootprintsGlimpse() ];

             case 3:
              glimpse_1 = _b.sent();
              if (!this.alive(id)) return [ 2 ];
              signature = __spreadArrays([ glimpse_1.artRoot, glimpse_1.file ], glimpse_1.overlays.map(function(item) {
                return item.file;
              })).join("/");
              if (signature === this.signature) return [ 2 ];
              this.loading && this.loading.dispose();
              owner_1 = new FootprintsArtwork_1.FootprintsArtwork(glimpse_1.artRoot);
              this.loading = owner_1;
              _b.label = 4;

             case 4:
              _b.trys.push([ 4, 6, 7, 8 ]);
              return [ 4, Promise.all(__spreadArrays([ glimpse_1.file ], glimpse_1.overlays.map(function(item) {
                return item.file;
              })).map(function(file) {
                return owner_1.load(file);
              })) ];

             case 5:
              _a = _b.sent(), base = _a[0], layers_1 = _a.slice(1);
              if (!this.alive(id)) {
                owner_1.dispose();
                return [ 2 ];
              }
              this.clearPreview();
              this.scope = owner_1;
              this.preview = new cc.Node("footprintsGlimpse");
              this.preview.zIndex = 1;
              this.node.addChild(this.preview);
              width = this.node.width - 2 * windowInset;
              height = this.node.height - 2 * windowInset;
              clip = new cc.Node("footprintsWindow");
              clip.setContentSize(width, height);
              mask = clip.addComponent(cc.Mask);
              mask.type = cc.Mask.Type.IMAGE_STENCIL;
              mask.spriteFrame = roundedWindowStencil(width, height);
              mask.alphaThreshold = .5;
              this.preview.addChild(clip);
              art_1 = new cc.Node("footprintsDriftingScene");
              this.drift = art_1;
              clip.addChild(art_1);
              owner_1.picture(art_1, "footprintsWindowBase", base, glimpse_1.width, glimpse_1.height);
              glimpse_1.overlays.forEach(function(slice, i) {
                return owner_1.slice(art_1, "footprintsWindowElement", layers_1[i], slice, glimpse_1.width, glimpse_1.height);
              });
              if (!tintTexture) {
                tintTexture = new cc.Texture2D();
                tintTexture.initWithData(new Uint8Array([ 255, 255, 255, 255 ]), cc.Texture2D.PixelFormat.RGBA8888, 1, 1);
                tintTexture.packable = false;
              }
              tint = owner_1.picture(art_1, "footprintsWindowTint", tintTexture, glimpse_1.width, glimpse_1.height);
              this.tint = tint;
              tint.color = paper;
              tint.opacity = 17;
              art_1.setScale(Math.max((width + 2 * panX + 4) / glimpse_1.width, (height + 2 * panY + 4) / glimpse_1.height));
              art_1.setPosition(panX, panY);
              cc.tween(art_1).repeatForever(cc.tween().to(7.5, {
                x: -panX,
                y: -panY
              }, {
                easing: "sineInOut"
              }).to(7.5, {
                x: panX,
                y: panY
              }, {
                easing: "sineInOut"
              })).start();
              cc.tween(tint).repeatForever(cc.tween().to(7.5, {
                opacity: 0
              }, {
                easing: "sineInOut"
              }).to(7.5, {
                opacity: 17
              }, {
                easing: "sineInOut"
              })).start();
              FootprintsArtwork_1.fade(clip, .72 * width, height, .14 * -width, 0, slateBlue, "right", 205);
              veilHeight = 194;
              FootprintsArtwork_1.fade(clip, width, veilHeight, 0, (veilHeight - height) / 2, slateBlue, "up", 236);
              this.signature = signature;
              return [ 3, 8 ];

             case 6:
              _1 = _b.sent();
              owner_1.dispose();
              return [ 3, 8 ];

             case 7:
              this.loading === owner_1 && (this.loading = null);
              return [ 7 ];

             case 8:
              return [ 3, 10 ];

             case 9:
              _2 = _b.sent();
              return [ 3, 10 ];

             case 10:
              return [ 2 ];
            }
          });
        });
      };
      FootprintsEntryArt.prototype.alive = function(id) {
        return cc.isValid(this.node, true) && this.generation === id;
      };
      FootprintsEntryArt.prototype.clearPreview = function() {
        cc.isValid(this.drift, true) && cc.Tween.stopAllByTarget(this.drift);
        cc.isValid(this.tint, true) && cc.Tween.stopAllByTarget(this.tint);
        this.scope && this.scope.dispose();
        if (cc.isValid(this.preview, true)) {
          this.preview.removeFromParent();
          this.preview.destroy();
        }
        this.scope = null;
        this.preview = null;
        this.drift = null;
        this.tint = null;
      };
      FootprintsEntryArt.prototype.onDestroy = function() {
        this.generation++;
        this.loading && this.loading.dispose();
        this.clearPreview();
      };
      FootprintsEntryArt = __decorate([ ccclass ], FootprintsEntryArt);
      return FootprintsEntryArt;
    }(cc.Component);
    function createFootprintsEntry(parent, y, width, ready, open) {
      var height = exports.FOOTPRINTS_ENTRY_HEIGHT;
      var button = new cc.Node("footprintsEntry");
      button.setContentSize(width, height);
      button.setPosition(0, y);
      parent.addChild(button);
      UIManager_1.uimanager.createRect(button, "footprintsEntryShadow", width, height, new cc.Color(70, 88, 98), 62, entryRadius, 0, -6);
      UIManager_1.uimanager.createRect(button, "footprintsEntryFace", width, height, mistBlue, 255, entryRadius);
      UIManager_1.uimanager.createRect(button, "footprintsWindowBacking", width - 2 * windowInset, height - 2 * windowInset, new cc.Color(78, 101, 113), 255, entryRadius - windowInset);
      UIManager_1.uimanager.addPressButton(button);
      var art = button.addComponent(FootprintsEntryArt);
      var refresh = function() {
        void art.refresh(ready);
      };
      var left = -width / 2 + 34;
      var title = UIManager_1.uimanager.createLabel(button, "\u8db3\u8ff9", left + 89, -height / 2 + 111, 73, lettering, 178, 90);
      title.node.name = "footprintsEntryTitle";
      title.node.color = lettering;
      title.fontFamily = "Songti SC";
      title.horizontalAlign = cc.Label.HorizontalAlign.LEFT;
      title.enableWrapText = false;
      var captionWidth = width - 68;
      var caption = UIManager_1.uimanager.createLabel(button, "\u4e16\u754c\u8fd9\u4e48\u5927\uff0c\u4ece\u8fd9\u91cc\u51fa\u53d1", left + captionWidth / 2, -height / 2 + 52, 24, lettering, captionWidth, 32);
      caption.node.name = "footprintsEntryCaption";
      caption.node.color = lettering;
      caption.horizontalAlign = cc.Label.HorizontalAlign.LEFT;
      caption.enableWrapText = false;
      button.on(cc.Node.EventType.TOUCH_END, function() {
        return open(refresh);
      });
      art.scheduleOnce(refresh, .35);
    }
    exports.createFootprintsEntry = createFootprintsEntry;
    cc._RF.pop();
  }, {
    "../../script/manager/CloudService": void 0,
    "../../script/manager/UIManager": void 0,
    "./FootprintsArtwork": "FootprintsArtwork"
  } ],
  FootprintsLock: [ function(require, module, exports) {
    "use strict";
    cc._RF.push(module, "5d377YpkBlN7bbvlAXwGCXc", "FootprintsLock");
    "use strict";
    Object.defineProperty(exports, "__esModule", {
      value: true
    });
    exports.paintLockFrame = exports.drawVideoBadge = exports.createLockGlyph = exports.unlockLockFrames = exports.lockFrameSeconds = void 0;
    exports.lockFrameSeconds = .052;
    exports.unlockLockFrames = [ {
      lift: 0,
      angle: 0,
      glint: 0,
      opacity: 255
    }, {
      lift: -2,
      angle: -3,
      glint: 0,
      opacity: 255
    }, {
      lift: 0,
      angle: -2,
      glint: 0,
      opacity: 255
    }, {
      lift: 6,
      angle: 9,
      glint: 0,
      opacity: 255
    }, {
      lift: 10,
      angle: 22,
      glint: .55,
      opacity: 255,
      opens: true
    }, {
      lift: 10,
      angle: 36,
      glint: .92,
      opacity: 255
    }, {
      lift: 7,
      angle: 33,
      glint: 1,
      opacity: 255
    }, {
      lift: 5,
      angle: 30,
      glint: .82,
      opacity: 255
    }, {
      lift: 5,
      angle: 30,
      glint: .52,
      opacity: 225
    }, {
      lift: 5,
      angle: 30,
      glint: .25,
      opacity: 143
    }, {
      lift: 5,
      angle: 30,
      glint: .1,
      opacity: 61
    }, {
      lift: 5,
      angle: 30,
      glint: 0,
      opacity: 0
    } ];
    function createLockGlyph(parent) {
      var glyph = new cc.Node("lockGlyph");
      parent.addChild(glyph);
      glyph.y = 21;
      var brush = glyph.addComponent(cc.Graphics);
      brush.lineCap = cc.Graphics.LineCap.ROUND;
      paintLockFrame(glyph, exports.unlockLockFrames[0]);
      return glyph;
    }
    exports.createLockGlyph = createLockGlyph;
    function drawVideoBadge(parent) {
      var icon = new cc.Node("videoGlyph");
      parent.addChild(icon);
      var brush = icon.addComponent(cc.Graphics);
      brush.fillColor = new cc.Color(68, 110, 91);
      brush.roundRect(-21, -13, 42, 26, 8);
      brush.fill();
      brush.fillColor = new cc.Color(255, 246, 219);
      brush.moveTo(-5, 8);
      brush.lineTo(9, 0);
      brush.lineTo(-5, -8);
      brush.close();
      brush.fill();
    }
    exports.drawVideoBadge = drawVideoBadge;
    function paintLockFrame(glyph, pose) {
      var brush = glyph.getComponent(cc.Graphics);
      brush.clear();
      glyph.opacity = pose.opacity;
      var angle = pose.angle * Math.PI / 180;
      var sine = Math.sin(angle);
      var cosine = Math.cos(angle);
      var hinge = -17;
      var origin = 3 + pose.lift;
      var transform = function(x, y) {
        return cc.v2(hinge + x * cosine - y * sine, origin + x * sine + y * cosine);
      };
      var start = transform(0, 0);
      var left = transform(0, 16);
      var crownLeft = transform(0, 41);
      var crownRight = transform(34, 41);
      var right = transform(34, 16);
      var end = transform(34, 0);
      for (var _i = 0, _a = [ [ 7, new cc.Color(165, 121, 74) ], [ 4, new cc.Color(255, 240, 210) ] ]; _i < _a.length; _i++) {
        var _b = _a[_i], width = _b[0], color = _b[1];
        brush.strokeColor = color;
        brush.lineWidth = width;
        brush.moveTo(start.x, start.y);
        brush.lineTo(left.x, left.y);
        brush.bezierCurveTo(crownLeft.x, crownLeft.y, crownRight.x, crownRight.y, right.x, right.y);
        brush.lineTo(end.x, end.y);
        brush.stroke();
      }
      brush.roundRect(-31, -23, 62, 39, 13);
      brush.fillColor = new cc.Color(239, 203, 143);
      brush.strokeColor = new cc.Color(170, 126, 78);
      brush.lineWidth = 2;
      brush.fill();
      brush.stroke();
      brush.fillColor = new cc.Color(223, 155, 131);
      brush.roundRect(-23, -12, 8, 9, 3);
      brush.roundRect(15, -12, 8, 9, 3);
      brush.fill();
      brush.fillColor = new cc.Color(141, 91, 59);
      brush.roundRect(-5, -13, 10, 12, 4);
      brush.fill();
      if (pose.glint > 0) {
        var size = pose.glint;
        brush.fillColor = new cc.Color(255, 229, 157, Math.round(230 * size));
        brush.moveTo(38, 31 + 9 * size);
        brush.lineTo(38 + 5 * size, 31);
        brush.lineTo(38, 31 - 9 * size);
        brush.lineTo(38 - 5 * size, 31);
        brush.close();
        brush.circle(27, 47, 2.6 * size);
        brush.fill();
      }
    }
    exports.paintLockFrame = paintLockFrame;
    cc._RF.pop();
  }, {} ],
  FootprintsMarkerLayout: [ function(require, module, exports) {
    "use strict";
    cc._RF.push(module, "c01d8il4/hJxKafKF+0tEEm", "FootprintsMarkerLayout");
    "use strict";
    function _createForOfIteratorHelperLoose(o, allowArrayLike) {
      var it = "undefined" !== typeof Symbol && o[Symbol.iterator] || o["@@iterator"];
      if (it) return (it = it.call(o)).next.bind(it);
      if (Array.isArray(o) || (it = _unsupportedIterableToArray(o)) || allowArrayLike && o && "number" === typeof o.length) {
        it && (o = it);
        var i = 0;
        return function() {
          if (i >= o.length) return {
            done: true
          };
          return {
            done: false,
            value: o[i++]
          };
        };
      }
      throw new TypeError("Invalid attempt to iterate non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method.");
    }
    function _unsupportedIterableToArray(o, minLen) {
      if (!o) return;
      if ("string" === typeof o) return _arrayLikeToArray(o, minLen);
      var n = Object.prototype.toString.call(o).slice(8, -1);
      "Object" === n && o.constructor && (n = o.constructor.name);
      if ("Map" === n || "Set" === n) return Array.from(o);
      if ("Arguments" === n || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(n)) return _arrayLikeToArray(o, minLen);
    }
    function _arrayLikeToArray(arr, len) {
      (null == len || len > arr.length) && (len = arr.length);
      for (var i = 0, arr2 = new Array(len); i < len; i++) arr2[i] = arr[i];
      return arr2;
    }
    var lockWidth = 101;
    var lockHeight = 119;
    function lockAnchor(target, bounds, floating) {
      var clamp = function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
      };
      var x = clamp(target.x, bounds.left, bounds.right);
      var y = clamp(target.y, bounds.bottom, bounds.top);
      var clear = function clear(x, y) {
        return floating.every(function(rect) {
          return Math.abs(rect.x - x) >= rect.halfWidth - 1e-6 || Math.abs(rect.y - y) >= rect.halfHeight - 1e-6;
        });
      };
      if (clear(x, y)) return {
        x: x,
        y: y
      };
      var xs = [ x, bounds.left, bounds.right ], ys = [ y, bounds.bottom, bounds.top ];
      for (var _iterator = _createForOfIteratorHelperLoose(floating), _step; !(_step = _iterator()).done; ) {
        var rect = _step.value;
        xs.push(clamp(rect.x - rect.halfWidth, bounds.left, bounds.right), clamp(rect.x + rect.halfWidth, bounds.left, bounds.right));
        ys.push(clamp(rect.y - rect.halfHeight, bounds.bottom, bounds.top), clamp(rect.y + rect.halfHeight, bounds.bottom, bounds.top));
      }
      var best = {
        x: x,
        y: y
      }, distance = Infinity;
      for (var _i = 0, _xs = xs; _i < _xs.length; _i++) {
        var cx = _xs[_i];
        for (var _iterator2 = _createForOfIteratorHelperLoose(ys), _step2; !(_step2 = _iterator2()).done; ) {
          var cy = _step2.value;
          var d = Math.pow(cx - target.x, 2) + Math.pow(cy - target.y, 2);
          if (d < distance && clear(cx, cy)) {
            best = {
              x: cx,
              y: cy
            };
            distance = d;
          }
        }
      }
      return best;
    }
    function locksOverlap(a, b) {
      return Math.abs(a.x - b.x) < lockWidth && Math.abs(a.y - b.y) < lockHeight;
    }
    function visibleLocks(candidates, opening) {
      return candidates.filter(function(_ref, index) {
        var spot = _ref.spot;
        return !opening.some(function(other) {
          return locksOverlap(spot, other);
        }) && !candidates.slice(0, index).some(function(earlier) {
          return locksOverlap(spot, earlier.spot);
        });
      });
    }
    module.exports = {
      lockWidth: lockWidth,
      lockHeight: lockHeight,
      lockAnchor: lockAnchor,
      visibleLocks: visibleLocks
    };
    cc._RF.pop();
  }, {} ],
  FootprintsMusic: [ function(require, module, exports) {
    "use strict";
    cc._RF.push(module, "0aacd6sEKlF4LrIAcdc+YbG", "FootprintsMusic");
    "use strict";
    module.exports = {
      prefix: "cocos-zyx/remote/music/footprints/",
      tracks: [ {
        file: "footprints-1.54c4f94e1e2043e1.mp3",
        bytes: 2078828,
        sha256: "54c4f94e1e2043e13fd7d40552e8c20b991ff190dfe68531befbfb3733ff3a74"
      }, {
        file: "footprints-2.e33813a9498da7aa.mp3",
        bytes: 1463660,
        sha256: "e33813a9498da7aae81dd139cac742fb9d79a00bb2e257b5fe70fe0ded597a8f"
      }, {
        file: "footprints-3.5013455e45ef8d16.mp3",
        bytes: 1213388,
        sha256: "5013455e45ef8d1624e96254432417a0a864ed20839affbb4b8140ddb33d1058"
      } ]
    };
    cc._RF.pop();
  }, {} ],
  FootprintsPanel: [ function(require, module, exports) {
    "use strict";
    cc._RF.push(module, "ef52bjvEYdEM5YMRybkFJyS", "FootprintsPanel");
    "use strict";
    var __extends = this && this.__extends || function() {
      var extendStatics = function(d, b) {
        extendStatics = Object.setPrototypeOf || {
          __proto__: []
        } instanceof Array && function(d, b) {
          d.__proto__ = b;
        } || function(d, b) {
          for (var p in b) Object.prototype.hasOwnProperty.call(b, p) && (d[p] = b[p]);
        };
        return extendStatics(d, b);
      };
      return function(d, b) {
        extendStatics(d, b);
        function __() {
          this.constructor = d;
        }
        d.prototype = null === b ? Object.create(b) : (__.prototype = b.prototype, new __());
      };
    }();
    var __assign = this && this.__assign || function() {
      __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
          s = arguments[i];
          for (var p in s) Object.prototype.hasOwnProperty.call(s, p) && (t[p] = s[p]);
        }
        return t;
      };
      return __assign.apply(this, arguments);
    };
    var __decorate = this && this.__decorate || function(decorators, target, key, desc) {
      var c = arguments.length, r = c < 3 ? target : null === desc ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
      if ("object" === typeof Reflect && "function" === typeof Reflect.decorate) r = Reflect.decorate(decorators, target, key, desc); else for (var i = decorators.length - 1; i >= 0; i--) (d = decorators[i]) && (r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r);
      return c > 3 && r && Object.defineProperty(target, key, r), r;
    };
    var __awaiter = this && this.__awaiter || function(thisArg, _arguments, P, generator) {
      function adopt(value) {
        return value instanceof P ? value : new P(function(resolve) {
          resolve(value);
        });
      }
      return new (P || (P = Promise))(function(resolve, reject) {
        function fulfilled(value) {
          try {
            step(generator.next(value));
          } catch (e) {
            reject(e);
          }
        }
        function rejected(value) {
          try {
            step(generator["throw"](value));
          } catch (e) {
            reject(e);
          }
        }
        function step(result) {
          result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected);
        }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
      });
    };
    var __generator = this && this.__generator || function(thisArg, body) {
      var _ = {
        label: 0,
        sent: function() {
          if (1 & t[0]) throw t[1];
          return t[1];
        },
        trys: [],
        ops: []
      }, f, y, t, g;
      return g = {
        next: verb(0),
        throw: verb(1),
        return: verb(2)
      }, "function" === typeof Symbol && (g[Symbol.iterator] = function() {
        return this;
      }), g;
      function verb(n) {
        return function(v) {
          return step([ n, v ]);
        };
      }
      function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (_) try {
          if (f = 1, y && (t = 2 & op[0] ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 
          0) : y.next) && !(t = t.call(y, op[1])).done) return t;
          (y = 0, t) && (op = [ 2 & op[0], t.value ]);
          switch (op[0]) {
           case 0:
           case 1:
            t = op;
            break;

           case 4:
            _.label++;
            return {
              value: op[1],
              done: false
            };

           case 5:
            _.label++;
            y = op[1];
            op = [ 0 ];
            continue;

           case 7:
            op = _.ops.pop();
            _.trys.pop();
            continue;

           default:
            if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (6 === op[0] || 2 === op[0])) {
              _ = 0;
              continue;
            }
            if (3 === op[0] && (!t || op[1] > t[0] && op[1] < t[3])) {
              _.label = op[1];
              break;
            }
            if (6 === op[0] && _.label < t[1]) {
              _.label = t[1];
              t = op;
              break;
            }
            if (t && _.label < t[2]) {
              _.label = t[2];
              _.ops.push(op);
              break;
            }
            t[2] && _.ops.pop();
            _.trys.pop();
            continue;
          }
          op = body.call(thisArg, _);
        } catch (e) {
          op = [ 6, e ];
          y = 0;
        } finally {
          f = t = 0;
        }
        if (5 & op[0]) throw op[1];
        return {
          value: op[0] ? op[1] : void 0,
          done: true
        };
      }
    };
    var __spreadArrays = this && this.__spreadArrays || function() {
      for (var s = 0, i = 0, il = arguments.length; i < il; i++) s += arguments[i].length;
      for (var r = Array(s), k = 0, i = 0; i < il; i++) for (var a = arguments[i], j = 0, jl = a.length; j < jl; j++, 
      k++) r[k] = a[j];
      return r;
    };
    Object.defineProperty(exports, "__esModule", {
      value: true
    });
    exports.showFootprints = exports.pickFootprintsMusic = void 0;
    var CloudService_1 = require("../../script/manager/CloudService");
    var ShareReward_1 = require("../../script/manager/ShareReward");
    var UIManager_1 = require("../../script/manager/UIManager");
    var AssetLoader_1 = require("../../script/manager/AssetLoader");
    var AudioManager_1 = require("../../script/manager/AudioManager");
    var MoodArt_1 = require("../../script/zyxGame/MoodArt");
    var FootprintsArtwork_1 = require("./FootprintsArtwork");
    var FootprintsCompletion_1 = require("./FootprintsCompletion");
    var FootprintsCityShare_1 = require("./FootprintsCityShare");
    var FootprintsLock_1 = require("./FootprintsLock");
    var FootprintsSceneGlass_1 = require("./FootprintsSceneGlass");
    var FootprintsMarkerLayout_1 = require("./FootprintsMarkerLayout");
    var music = require("./FootprintsMusic");
    function pickFootprintsMusic() {
      var track = music.tracks[Math.floor(Math.random() * music.tracks.length)];
      if (CloudService_1.getApiBase().startsWith("http://127.0.0.1:8080/") && "undefined" !== typeof location) return location.origin + "/" + music.prefix + track.file;
      return "https://cdn.tcjstory.cn/" + music.prefix + track.file;
    }
    exports.pickFootprintsMusic = pickFootprintsMusic;
    var ccclass = cc._decorator.ccclass;
    var cream = new cc.Color(255, 240, 210);
    var paper = new cc.Color(249, 240, 224);
    var ink = new cc.Color(70, 57, 53);
    var moss = new cc.Color(62, 109, 72);
    var shareInk = new cc.Color(48, 82, 68);
    var maroon = new cc.Color(139, 51, 70);
    var blue = new cc.Color(36, 42, 64);
    var maximumStops = 3;
    var decorationRevealSeconds = .36;
    function title(parent, name, value, x, y, size, width, color, left) {
      void 0 === color && (color = ink);
      void 0 === left && (left = false);
      var label = UIManager_1.uimanager.createLabel(parent, value, x, y, size, color, width, 1.56 * size);
      label.node.name = name;
      label.node.color = color;
      label.horizontalAlign = left ? cc.Label.HorizontalAlign.LEFT : cc.Label.HorizontalAlign.CENTER;
      label.enableWrapText = false;
      return label;
    }
    function button(parent, name, value, x, y, width, height, color, onTap, foreground, alpha) {
      void 0 === foreground && (foreground = ink);
      void 0 === alpha && (alpha = 255);
      var node = alpha ? UIManager_1.uimanager.createRect(parent, name, width, height, color, alpha, Math.min(27, height / 2), x, y) : child(parent, name);
      node.setContentSize(width, height);
      node.setPosition(x, y);
      var press = UIManager_1.uimanager.addPressButton(node);
      value && title(node, "label", value, 0, 0, 23, width - 12, foreground);
      node.on(cc.Node.EventType.TOUCH_END, function() {
        press.interactable && onTap();
      });
      return node;
    }
    function shareButton(parent, name, x, y, width, height, onTap, reference) {
      var sourceLabel = null === reference || void 0 === reference ? void 0 : reference.getChildByName("label");
      var node = button(parent, name, sourceLabel ? "" : "\u5206\u4eab", x, y, width, height, cream, onTap, shareInk);
      if (sourceLabel) {
        var label = cc.instantiate(sourceLabel);
        node.addChild(label);
        label.getComponent(cc.Label).string = "\u5206\u4eab";
        label.color = shareInk;
      }
      return node;
    }
    function child(parent, name) {
      var node = new cc.Node(name);
      parent.addChild(node);
      return node;
    }
    function remove(node) {
      if (!cc.isValid(node, true)) return;
      stopBranch(node);
      node.removeFromParent();
      node.destroy();
    }
    var FootprintsPanel = function(_super) {
      __extends(FootprintsPanel, _super);
      function FootprintsPanel() {
        var _this = null !== _super && _super.apply(this, arguments) || this;
        _this.walletLabels = [];
        _this.progressLabels = [];
        _this.markers = new Map();
        _this.cities = [];
        _this.routes = [];
        _this.routeTabOffset = 0;
        _this.activeId = "";
        _this.exploring = false;
        _this.loading = false;
        _this.busy = false;
        _this.changed = false;
        _this.stamp = "";
        _this.request = 0;
        _this.purchases = [];
        _this.openings = new Map();
        _this.markerAlignmentPending = false;
        _this.fit = 1;
        _this.sharing = false;
        _this.routeFocus = "";
        _this.browsingRegion = "";
        _this.ringStarted = 0;
        _this.ringFrom = 0;
        _this.showEarnedProgress = false;
        _this.ringTick = null;
        _this.layout = function() {
          var _a = _this.area, x = _a.x, y = _a.y, width = _a.width, height = _a.height, top = _a.top, bottom = _a.bottom, side = _a.side;
          var stamp = [ x, y, width, height, top, bottom, side ].join(":");
          if (_this.stamp === stamp) return;
          _this.stamp = stamp;
          _this.node.setContentSize(cc.winSize.width, cc.winSize.height);
          _this.completionShield && _this.completionShield.setContentSize(cc.winSize.width, cc.winSize.height);
          UIManager_1.uimanager.drawRect(_this.matte, cc.winSize.width + 2, cc.winSize.height + 2, blue);
          _this.frame.setPosition(x, y);
          _this.locks.setPosition(x, y);
          _this.canvas && _this.fitArt();
          _this.renderHud();
          _this.layoutCompletion();
          _this.city && _this.playQuote(false);
          _this.exploring && (_this.busy ? _this.markerAlignmentPending = true : _this.updateMarkers(true));
        };
        _this.captionAt = 0;
        return _this;
      }
      Object.defineProperty(FootprintsPanel.prototype, "routeHeight", {
        get: function() {
          return this.area.height < 1320 ? 238 : 260;
        },
        enumerable: false,
        configurable: true
      });
      FootprintsPanel.prototype.startPanel = function(viewport, ready, onProfile, onReturn) {
        var _this = this;
        this.viewport = viewport;
        this.onProfile = onProfile;
        this.onReturn = onReturn;
        this.matte = UIManager_1.uimanager.createRect(this.node, "footprintsMatte", cc.winSize.width, cc.winSize.height, blue);
        this.matte.zIndex = -1;
        this.frame = child(this.node, "footprintsFrame");
        this.frame.zIndex = 0;
        this.locks = child(this.node, "footprintsLocks");
        this.locks.zIndex = 2;
        this.layout();
        this.schedule(this.layout, .2);
        var load = function() {
          return __awaiter(_this, void 0, void 0, function() {
            var listing, regions_1, first, benefits, message, _1;
            var _this = this;
            return __generator(this, function(_a) {
              switch (_a.label) {
               case 0:
                _a.trys.push([ 0, 5, , 6 ]);
                return [ 4, ready() ];

               case 1:
                _a.sent();
                if (!this.alive()) return [ 2 ];
                return [ 4, CloudService_1.cloudService.getFootprintsDirectory() ];

               case 2:
                listing = _a.sent();
                if (!this.alive()) return [ 2 ];
                this.cities = listing.cities;
                regions_1 = Array.from(new Set(this.cities.map(function(city) {
                  return city.region;
                })));
                this.routes = listing.routes || regions_1.map(function(region, i) {
                  return {
                    region: region,
                    unlocked: 0 === i,
                    completed: false,
                    blockedBy: 0 === i ? void 0 : regions_1[0],
                    ready: _this.cities.some(function(city) {
                      return city.region === region && city.available;
                    })
                  };
                });
                this.activeId = listing.activeCityId;
                this.accept(listing.profile);
                first = this.cities.find(function(city) {
                  return city.id === _this.activeId;
                });
                if (!first) return [ 3, 4 ];
                return [ 4, this.select(first) ];

               case 3:
                _a.sent();
                _a.label = 4;

               case 4:
                benefits = listing.legacyBenefits;
                if (this.alive() && benefits) {
                  message = [ benefits.stars && "\u8fc7\u5f80\u8db3\u8ff9\u5df2\u6298\u7b97\u4e3a " + benefits.stars + " \u9897\u661f\u661f", benefits.beans && "\u65e7\u57ce\u95e8\u7968\u5dee\u4ef7\u5df2\u8fd4\u8fd8 " + benefits.beans + " \u9897\u5f00\u5fc3\u8c46" ].filter(Boolean).join("\uff0c");
                  UIManager_1.uimanager.showToast(message, 3.5);
                  void CloudService_1.cloudService.acknowledgeFootprintBenefits().catch(function() {});
                }
                return [ 3, 6 ];

               case 5:
                _1 = _a.sent();
                this.alive() && this.showLoading("\u8db3\u8ff9\u6682\u65f6\u6253\u4e0d\u5f00\uff0c\u70b9\u6b64\u91cd\u8bd5", load);
                return [ 3, 6 ];

               case 6:
                return [ 2 ];
              }
            });
          });
        };
        this.showLoading("\u6b63\u5728\u6253\u5f00\u8db3\u8ff9\u2026");
        void load();
      };
      FootprintsPanel.prototype.alive = function(request) {
        void 0 === request && (request = this.request);
        return cc.isValid(this.node, true) && this.request === request;
      };
      Object.defineProperty(FootprintsPanel.prototype, "area", {
        get: function() {
          var region = this.viewport();
          var safe = UIManager_1.uimanager.getSafeAreaMetrics();
          var width = region.width, height = region.height;
          var dx = (cc.winSize.width - width) / 2, dy = (cc.winSize.height - height) / 2;
          var top = height / 2 - Math.max(16, Math.max(safe.top, safe.menuBottom) + 7 - (dy - region.y));
          var bottom = -height / 2 + Math.max(12, safe.bottom - (dy + region.y));
          var side = width / 2 - Math.max(19, safe.left + 7 - (dx + region.x), safe.right + 7 - (dx - region.x));
          return __assign(__assign({}, region), {
            top: top,
            bottom: bottom,
            side: side
          });
        },
        enumerable: false,
        configurable: true
      });
      FootprintsPanel.prototype.updateProfile = function(profile) {
        if (!this.alive() || this.account === profile || this.account && (this.account.assetRevision || 0) > (profile.assetRevision || 0)) return false;
        this.account = profile;
        this.updateValues();
        return true;
      };
      FootprintsPanel.prototype.getReplayCity = function() {
        if (!this.alive() || !this.canvas || this.loading || this.busy || this.purchases.length || this.openings.size || this.departure || this.sharing) return null;
        return {
          id: this.city.id,
          name: this.city.name
        };
      };
      FootprintsPanel.prototype.replayCity = function(cityId, reset) {
        var _a;
        return __awaiter(this, void 0, Promise, function() {
          var request, city, result;
          return __generator(this, function(_b) {
            switch (_b.label) {
             case 0:
              if ((null === (_a = this.getReplayCity()) || void 0 === _a ? void 0 : _a.id) !== cityId) throw new Error("\u8bf7\u7b49\u57ce\u5e02\u573a\u666f\u51c6\u5907\u597d\u540e\u91cd\u8bd5");
              request = this.request;
              city = this.city;
              this.busy = true;
              _b.label = 1;

             case 1:
              _b.trys.push([ 1, , 4, 5 ]);
              return [ 4, reset() ];

             case 2:
              result = _b.sent();
              if (!this.alive(request)) return [ 2, result ];
              this.activeId = result.activeCityId;
              this.changed = true;
              this.exploring = false;
              this.routeFocus = cityId;
              this.clearCompletion();
              this.setCompletionShield(false);
              this.clearCity();
              this.accept(result.profile);
              this.busy = false;
              return [ 4, this.select(city) ];

             case 3:
              _b.sent();
              return [ 2, result ];

             case 4:
              this.alive(request) && (this.busy = false);
              return [ 7 ];

             case 5:
              return [ 2 ];
            }
          });
        });
      };
      FootprintsPanel.prototype.accept = function(profile) {
        this.updateProfile(profile) && this.onProfile(profile);
      };
      FootprintsPanel.prototype.showLoading = function(message, retry) {
        remove(this.status);
        this.status = child(this.node, "footprintsLoadStatus");
        this.status.zIndex = 10;
        var _a = this.area, x = _a.x, y = _a.y;
        this.status.setPosition(x, y);
        retry ? button(this.status, "footprintsRetry", message, 0, 0, 405, 73, cream, retry) : title(this.status, "label", message, 0, 0, 25, 390, cream);
      };
      FootprintsPanel.prototype.select = function(city, arriving) {
        var _a;
        void 0 === arriving && (arriving = false);
        return __awaiter(this, void 0, Promise, function() {
          var switched, id, nextScope, data, scope, blurred, previous, root_1, backdrop, stripHeight, topEdge, bottomEdge, art, veil, _2;
          var _this = this;
          return __generator(this, function(_b) {
            switch (_b.label) {
             case 0:
              if (this.busy || this.purchases.length || !this.canOpenRoute(city.region)) return [ 2 ];
              if (!city.available) {
                UIManager_1.uimanager.showToast("\u57ce\u5e02\u5373\u5c06\u5f00\u653e");
                return [ 2 ];
              }
              switched = (null === (_a = this.city) || void 0 === _a ? void 0 : _a.id) !== city.id;
              this.browsingRegion = city.region;
              this.ringStarted = Date.now();
              this.ringFrom = 0;
              this.showEarnedProgress = false;
              if (!switched && !this.loading && this.canvas) {
                this.renderHud();
                this.playQuote(false);
                return [ 2 ];
              }
              arriving || (this.routeFocus = city.id);
              id = ++this.request;
              this.city = city;
              this.loading = true;
              arriving || this.clearCity();
              this.renderHud();
              this.playQuote(true);
              arriving || this.showLoading("\u6b63\u5728\u51c6\u5907\u57ce\u5e02\u573a\u666f\u2026");
              _b.label = 1;

             case 1:
              _b.trys.push([ 1, 6, 7, 8 ]);
              return [ 4, CloudService_1.cloudService.getFootprintsCity(city.id) ];

             case 2:
              data = _b.sent();
              if (!this.alive(id)) return [ 2 ];
              data.routes && (this.routes = data.routes);
              city.owned = data.owned;
              city.entryCost = data.entryCost;
              city.count = data.unlocked.length;
              this.accept(data.profile);
              scope = nextScope = new FootprintsArtwork_1.FootprintsArtwork(data.scene.artRoot);
              return [ 4, scope.load(data.scene.blur) ];

             case 3:
              blurred = _b.sent();
              if (!this.alive(id)) return [ 2 ];
              previous = arriving ? this.canvas : null;
              if (previous) {
                this.canvas = null;
                this.artScope = null;
              }
              this.artScope = scope;
              root_1 = child(this.frame, "footprintsCityCanvas");
              backdrop = scope.picture(root_1, "footprintsSoftBackdrop", blurred, blurred.width, blurred.height);
              stripHeight = Math.ceil(.05 * blurred.height);
              topEdge = scope.picture(root_1, "footprintsSoftTop", blurred, blurred.width, stripHeight, cc.rect(0, 0, blurred.width, stripHeight));
              bottomEdge = scope.picture(root_1, "footprintsSoftBottom", blurred, blurred.width, stripHeight, cc.rect(0, blurred.height - stripHeight, blurred.width, stripHeight));
              topEdge.scaleY = bottomEdge.scaleY = -1;
              art = child(root_1, "footprintsArt");
              veil = scope.picture(root_1, "footprintsCityGlass", blurred, blurred.width, blurred.height);
              veil.active = !city.owned;
              this.canvas = {
                root: root_1,
                backdrop: backdrop,
                topEdge: topEdge,
                bottomEdge: bottomEdge,
                art: art,
                veil: veil,
                data: data,
                scope: scope,
                painted: new Map(),
                full: false
              };
              this.fitArt();
              if (previous) {
                this.outgoingCanvas = previous;
                root_1.opacity = 0;
                cc.tween(root_1).to(.4, {
                  opacity: 255
                }, {
                  easing: "sineInOut"
                }).call(function() {
                  var _a;
                  _this.releaseOutgoingCanvas();
                  _this.exploring || (null === (_a = _this.canvas) || void 0 === _a ? void 0 : _a.root) !== root_1 || _this.drawOverviewGlass();
                }).start();
              }
              if (!city.owned) return [ 3, 5 ];
              return [ 4, this.loadArt(this.canvas) ];

             case 4:
              _b.sent();
              _b.label = 5;

             case 5:
              if (!this.alive(id)) return [ 2 ];
              this.loading = false;
              remove(this.status);
              this.status = null;
              if (arriving) {
                this.drawOverviewGlass();
                this.renderAction();
                this.updateValues();
                this.finishDeparture();
              } else {
                this.renderHud();
                this.playQuote(false);
              }
              return [ 3, 8 ];

             case 6:
              _2 = _b.sent();
              if (!this.alive(id)) return [ 2 ];
              this.loading = false;
              if (arriving) {
                this.clearCity();
                this.departure = null;
                this.setCompletionShield(false);
              }
              this.showLoading("\u57ce\u5e02\u573a\u666f\u52a0\u8f7d\u5931\u8d25\uff0c\u70b9\u6b64\u91cd\u8bd5", function() {
                _this.clearCity();
                void _this.select(city);
              });
              return [ 3, 8 ];

             case 7:
              nextScope && nextScope !== this.artScope && nextScope.dispose();
              return [ 7 ];

             case 8:
              return [ 2 ];
            }
          });
        });
      };
      FootprintsPanel.prototype.fitArt = function() {
        var _a = this.canvas, art = _a.art, data = _a.data, backdrop = _a.backdrop, topEdge = _a.topEdge, bottomEdge = _a.bottomEdge, veil = _a.veil;
        var _b = data.scene.canvas, width = _b.width, height = _b.height;
        var area = this.area;
        this.fit = Math.min(area.width / width, area.height / height);
        art.setContentSize(width, height);
        cc.Tween.stopAllByTarget(art);
        art.setScale(this.fit * (this.exploring ? 1.012 : 1));
        var stretch = Math.max(cc.winSize.width / width, cc.winSize.height / height);
        var coverWidth = width * stretch + 4;
        var coverHeight = height * stretch + 4;
        veil.setContentSize(coverWidth, coverHeight);
        veil.setPosition(-area.x, -area.y);
        var fittedWidth = width * this.fit;
        var fittedHeight = height * this.fit;
        var fillsWidth = fittedWidth >= cc.winSize.width - 1 && Math.abs(area.x) < 1;
        backdrop.setContentSize(fillsWidth ? fittedWidth + 2 : coverWidth, fillsWidth ? fittedHeight + 2 : coverHeight);
        backdrop.setPosition(fillsWidth ? 0 : -area.x, fillsWidth ? 0 : -area.y);
        var padding = (cc.winSize.height - fittedHeight) / 2;
        var topGap = padding - area.y;
        var bottomGap = padding + area.y;
        topEdge.active = fillsWidth && topGap > 1;
        bottomEdge.active = fillsWidth && bottomGap > 1;
        if (topEdge.active) {
          topEdge.setContentSize(fittedWidth + 2, topGap + 2);
          topEdge.y = (fittedHeight + topGap) / 2;
        }
        if (bottomEdge.active) {
          bottomEdge.setContentSize(fittedWidth + 2, bottomGap + 2);
          bottomEdge.y = -(fittedHeight + bottomGap) / 2;
        }
      };
      FootprintsPanel.prototype.loadArt = function(canvas) {
        return __awaiter(this, void 0, Promise, function() {
          var art, data, scope, textures, owned, slices;
          var _this = this;
          return __generator(this, function(_a) {
            switch (_a.label) {
             case 0:
              if (canvas.full) return [ 2 ];
              art = canvas.art, data = canvas.data, scope = canvas.scope;
              return [ 4, Promise.all(data.scene.bases.map(function(slice) {
                return scope.load(slice.file);
              })) ];

             case 1:
              textures = _a.sent();
              if (this.canvas !== canvas || !this.alive()) return [ 2 ];
              data.scene.bases.forEach(function(slice, i) {
                return scope.slice(art, "footprintsBase-" + i, textures[i], slice, data.scene.canvas.width, data.scene.canvas.height);
              });
              canvas.full = true;
              owned = new Set(data.unlocked);
              slices = data.scene.unlocks.filter(function(offer) {
                return owned.has(offer.id);
              });
              return [ 4, Promise.all(slices.map(function(offer) {
                return _this.addElement(canvas, offer);
              })) ];

             case 2:
              _a.sent();
              return [ 2 ];
            }
          });
        });
      };
      FootprintsPanel.prototype.addElement = function(canvas, offer, reveal) {
        void 0 === reveal && (reveal = false);
        return __awaiter(this, void 0, Promise, function() {
          var texture, size, sprite;
          return __generator(this, function(_a) {
            switch (_a.label) {
             case 0:
              if (canvas.painted.has(offer.id)) return [ 2 ];
              return [ 4, canvas.scope.load(offer.layer.file) ];

             case 1:
              texture = _a.sent();
              if (this.canvas !== canvas || !this.alive() || canvas.painted.has(offer.id)) return [ 2 ];
              size = canvas.data.scene.canvas;
              sprite = canvas.scope.slice(canvas.art, "footprintElement-" + offer.id, texture, offer.layer, size.width, size.height);
              sprite.zIndex = offer.paintOrder + 1;
              canvas.painted.set(offer.id, sprite);
              if (reveal) {
                sprite.opacity = 0;
                cc.tween(sprite).to(decorationRevealSeconds, {
                  opacity: 255
                }, {
                  easing: "sineOut"
                }).start();
              }
              return [ 2 ];
            }
          });
        });
      };
      FootprintsPanel.prototype.clearCity = function() {
        var _a;
        null === (_a = this.sharePreview) || void 0 === _a ? void 0 : _a.call(this);
        this.clearOverviewGlass();
        var canvas = this.canvas;
        this.canvas = null;
        this.purchases.length = 0;
        this.clearMarkers();
        this.openings.forEach(function(_a) {
          var finish = _a.finish;
          return finish();
        });
        this.releaseOutgoingCanvas();
        if (canvas) {
          canvas.painted.forEach(function(node) {
            return cc.Tween.stopAllByTarget(node);
          });
          cc.Tween.stopAllByTarget(canvas.art);
          cc.Tween.stopAllByTarget(canvas.veil);
        }
        this.artScope && this.artScope.dispose();
        canvas && remove(canvas.root);
        this.artScope = null;
      };
      FootprintsPanel.prototype.releaseOutgoingCanvas = function() {
        if (!this.outgoingCanvas) return;
        this.outgoingCanvas.scope.dispose();
        remove(this.outgoingCanvas.root);
        this.outgoingCanvas = null;
      };
      FootprintsPanel.prototype.renderHud = function(centerRoute, returning) {
        var _this = this;
        var _a, _b;
        void 0 === centerRoute && (centerRoute = false);
        void 0 === returning && (returning = false);
        if (this.ringTick) {
          this.unschedule(this.ringTick);
          this.ringTick = null;
        }
        var previousRoute = this.route;
        var previousPosition = !centerRoute && previousRoute && previousRoute.region === this.browsingRegion && previousRoute.focusId === (this.routeFocus || this.activeId) ? previousRoute.offset() / previousRoute.stopWidth : null;
        this.route = null;
        this.clearOverviewGlass();
        this.overviewGlassAnchor = null;
        remove(this.hud);
        this.hud = child(this.node, "footprintsUI");
        this.hud.zIndex = 3;
        var _c = this.area, x = _c.x, y = _c.y, width = _c.width, height = _c.height, top = _c.top, bottom = _c.bottom, side = _c.side;
        this.hud.setPosition(x, y);
        this.walletLabels = [];
        this.progressLabels = [];
        var glassDepth = Math.max(133, .116 * height);
        var glassOpacity = 114;
        FootprintsArtwork_1.fade(this.hud, width, glassDepth, 0, height / 2 - glassDepth / 2, blue, "down", glassOpacity);
        this.overviewTop = child(this.hud, "footprintsOverviewHeader");
        title(this.overviewTop, "footprintsTitle", "\u8db3\u8ff9", 0, top - 40, 47, 172, cream);
        button(this.overviewTop, "footprintsBack", "\u2039 \u9996\u9875", 55 - side, top - 41, 110, 61, blue, function() {
          return _this.close();
        }, cream, 150);
        this.wallet(this.overviewTop, side - 57, top - 41);
        this.exploreHud = child(this.hud, "footprintsExploreHud");
        button(this.exploreHud, "footprintsLeaveCity", "\u2039 \u8db3\u8ff9", 55 - side, top - 41, 110, 61, blue, function() {
          return _this.toggleScene(false);
        }, cream, 150);
        title(this.exploreHud, "footprintsCityTitle", (null === (_a = this.city) || void 0 === _a ? void 0 : _a.name) || "", 0, top - 35, 33, width - 246, cream);
        this.progressLabels.push(title(this.exploreHud, "footprintsProgress", "", 0, top - 74, 19, 234, cream));
        this.wallet(this.exploreHud, side - 57, top - 41);
        var footerCenter = -height / 2 + glassDepth / 2;
        FootprintsArtwork_1.fade(this.exploreHud, width, glassDepth, 0, footerCenter, blue, "up", glassOpacity);
        var tip = (null === (_b = this.city) || void 0 === _b ? void 0 : _b.trialOnly) && !this.city.total ? "\u8bd5\u73a9\u9884\u89c8 \xb7 \u573a\u666f\u7b79\u5907\u4e2d" : "\u70b9\u5c0f\u9501\uff0c\u7528\u5f00\u5fc3\u8c46\u6216\u770b\u89c6\u9891\u70b9\u4eae\u88c5\u9970";
        title(this.exploreHud, "footprintsTip", tip, 0, footerCenter, 18, width - 44, cream);
        this.bottom = child(this.hud, "footprintsOverviewBottom");
        this.quote = null;
        this.action = null;
        if (this.city) {
          var routeTop = bottom + this.routeHeight;
          FootprintsArtwork_1.fade(this.bottom, width + 2, .39 * height, 0, routeTop + .1 * height, blue, "up", 243);
          var gridWidth = 2 * side;
          var actionWidth = Math.max(180, Math.min(250, .355 * gridWidth));
          var copyWidth = gridWidth - actionWidth - 20;
          var copyX = copyWidth / 2 - side;
          var glassLeft = Math.max(-width / 2, -side - 18);
          var glassRight = -side + copyWidth + 14;
          var glass = this.overviewGlassAnchor = child(this.bottom, "footprintsOverviewGlassAnchor");
          glass.zIndex = -1;
          glass.setContentSize(glassRight - glassLeft, 282);
          glass.setPosition((glassLeft + glassRight) / 2, routeTop + 119);
          this.exploring && !returning || this.drawOverviewGlass();
          title(this.bottom, "footprintsRegion", this.city.region, copyX, routeTop + 202, 17, copyWidth, cream, true);
          title(this.bottom, "footprintsCityName", this.city.name, copyX, routeTop + 141, 82, copyWidth, cream, true);
          this.quote = title(this.bottom, "footprintsCityCaption", this.city.caption || "\u5f85\u5f00\u653e", copyX, routeTop + 65, 22, copyWidth, cream, true);
          this.city.caption && (this.quote.string = "");
          this.progressLabels.push(title(this.bottom, "footprintsOverviewProgress", "", copyX, routeTop + 25, 18, copyWidth, cream, true));
          if (this.city.available) {
            this.action = button(this.bottom, "footprintsCityAction", "", side - actionWidth / 2, routeTop + 58, actionWidth, 84, cream, function() {
              return _this.travel();
            });
            this.renderAction();
            this.renderOverviewShare();
          }
          this.renderRoute(this.bottom, width, bottom, height, previousPosition);
        }
        this.applyMode(false);
        this.updateValues();
      };
      FootprintsPanel.prototype.drawOverviewGlass = function() {
        var _a;
        var canvas = this.canvas;
        var anchor = this.overviewGlassAnchor;
        if (!anchor || anchor.width <= 0 || this.overviewGlass || !canvas || canvas.data.scene.id !== (null === (_a = this.city) || void 0 === _a ? void 0 : _a.id) || 255 !== canvas.root.opacity || this.city.owned && !canvas.full) return;
        var scale = canvas.art.scale;
        var veiled = canvas.veil.active;
        try {
          canvas.art.scale = this.fit;
          this.city.owned && (canvas.veil.active = false);
          this.overviewGlass = FootprintsSceneGlass_1.createSceneGlass(this.hud, canvas.root, anchor.x, anchor.y, anchor.width, anchor.height, "overview");
          this.overviewGlass.node.parent = anchor;
          this.overviewGlass.node.setPosition(0, 0);
        } finally {
          canvas.art.scale = scale;
          canvas.veil.active = veiled;
        }
      };
      FootprintsPanel.prototype.clearOverviewGlass = function() {
        var _a;
        null === (_a = this.overviewGlass) || void 0 === _a ? void 0 : _a.dispose();
        this.overviewGlass = null;
      };
      FootprintsPanel.prototype.wallet = function(parent, x, y) {
        var plate = UIManager_1.uimanager.createRect(parent, "footprintsWallet", 114, 61, blue, 158, 23, x, y);
        MoodArt_1.createMoodBeanMascot(plate, -32, 0, 31);
        this.walletLabels.push(title(plate, "footprintsBalance", "", 16, 0, 23, 70, cream));
      };
      FootprintsPanel.prototype.renderAction = function() {
        var _a, _b;
        if (!this.action) return;
        this.action.children.slice().forEach(remove);
        var width = this.action.width;
        if (this.city.owned) {
          var label = title(this.action, "label", "\u524d\u5f80 " + this.city.name + " \u203a", 0, 0, 25, width - 23);
          label.enableWrapText = true;
        } else if (void 0 === this.city.entryCost) title(this.action, "label", "\u89e3\u9501", 0, 0, 22, width - 23); else {
          title(this.action, "label", "\u89e3\u9501\u57ce\u5e02", .21 * -width, 0, 21, .5 * width);
          MoodArt_1.createMoodBeanMascot(this.action, .105 * width, 0, 29);
          title(this.action, "footprintsCityPrice", String(this.city.entryCost), .29 * width, 0, 24, .23 * width, (null === (_a = this.account) || void 0 === _a ? void 0 : _a.moodBeanBalance) >= this.city.entryCost ? moss : maroon);
        }
        var awaitingArrival = (null === (_b = this.departure) || void 0 === _b ? void 0 : _b.id) === this.city.id;
        this.action.opacity = awaitingArrival ? 0 : this.loading ? 175 : 255;
        this.action.getComponent(cc.Button).interactable = !awaitingArrival && !this.loading && (this.city.owned || void 0 !== this.city.entryCost);
      };
      FootprintsPanel.prototype.renderOverviewShare = function() {
        var _this = this;
        if (!this.action || !this.shareReady || this.departure || this.bottom.getChildByName("footprintsOverviewShare")) return;
        var _a = this.action, x = _a.x, y = _a.y, width = _a.width, height = _a.height;
        shareButton(this.bottom, "footprintsOverviewShare", x, y + height + 12, width, height, function() {
          void _this.shareCity();
        }, this.action);
      };
      Object.defineProperty(FootprintsPanel.prototype, "shareReady", {
        get: function() {
          var _a;
          return !this.loading && this.isCityComplete() && !!(null === (_a = this.canvas) || void 0 === _a ? void 0 : _a.full) && this.canvas.painted.size === this.city.total;
        },
        enumerable: false,
        configurable: true
      });
      FootprintsPanel.prototype.shareCity = function() {
        var _a;
        return __awaiter(this, void 0, Promise, function() {
          var _b, city, canvas, exploring, caption, imageUrl, error_1;
          var _this = this;
          return __generator(this, function(_c) {
            switch (_c.label) {
             case 0:
              if (!this.shareReady || this.busy || this.completionShield || this.sharing) return [ 2 ];
              _b = this, city = _b.city, canvas = _b.canvas, exploring = _b.exploring;
              caption = null === (_a = city.caption) || void 0 === _a ? void 0 : _a.trim();
              if (!caption) {
                UIManager_1.uimanager.showToast("\u57ce\u5e02\u6807\u8bed\u5c1a\u672a\u51c6\u5907\u597d");
                return [ 2 ];
              }
              this.sharing = true;
              _c.label = 1;

             case 1:
              _c.trys.push([ 1, 3, 4, 5 ]);
              return [ 4, FootprintsCityShare_1.createCityShareCard(this.node, canvas.art, caption, city.shareFocus) ];

             case 2:
              imageUrl = _c.sent();
              if (!this.alive() || this.canvas !== canvas || this.exploring !== exploring) return [ 2 ];
              if (imageUrl.startsWith("data:image/jpeg") && "undefined" !== typeof document) this.sharePreview = FootprintsCityShare_1.showCitySharePreview(imageUrl, caption, city.name, function() {
                _this.sharePreview = null;
              }); else if (!ShareReward_1.shareFootprintsCity(caption, imageUrl, city.id)) throw new Error("\u6682\u65f6\u65e0\u6cd5\u6253\u5f00\u5206\u4eab");
              return [ 3, 5 ];

             case 3:
              error_1 = _c.sent();
              this.alive() && this.canvas === canvas && UIManager_1.uimanager.showToast((null === error_1 || void 0 === error_1 ? void 0 : error_1.message) || "\u6682\u65f6\u65e0\u6cd5\u751f\u6210\u5206\u4eab\u56fe");
              return [ 3, 5 ];

             case 4:
              this.sharing = false;
              return [ 7 ];

             case 5:
              return [ 2 ];
            }
          });
        });
      };
      FootprintsPanel.prototype.renderRoute = function(parent, width, bottom, height, previousPosition) {
        var _this = this;
        var _a;
        var routeHeight = this.routeHeight;
        var bleed = Math.max(45, bottom + height / 2 + 35);
        var board = UIManager_1.uimanager.createRect(parent, "footprintsRoute", width + 2, routeHeight + bleed + 6, paper, 255, 38, 0, bottom + (routeHeight - bleed) / 2 - 3);
        var head = routeHeight / 2 + bleed / 2 - 47;
        this.renderRouteTabs(board, head, width - 36);
        var region = this.cities.filter(function(city) {
          return city.region === _this.browsingRegion;
        });
        var gutter = Math.min(62, .095 * width);
        var viewWidth = width - 2 * gutter;
        var stopWidth = Math.min(146, viewWidth / 4.3);
        var focusId = this.routeFocus || this.activeId;
        var focusIndex = region.findIndex(function(city) {
          return city.id === focusId;
        });
        var scrollNode = child(board, "footprintsRouteScroll");
        scrollNode.setPosition(0, head - 119);
        scrollNode.setContentSize(viewWidth, 155);
        var view = child(scrollNode, "view");
        view.setContentSize(viewWidth, 155);
        view.addComponent(cc.Mask).type = cc.Mask.Type.RECT;
        var rows = child(view, "content");
        var span = Math.max(viewWidth, region.length * stopWidth);
        rows.setContentSize(span, 155);
        rows.x = (span - viewWidth) / 2;
        var x0 = (stopWidth - span) / 2;
        if (region.length > 1) {
          var line = child(rows, "footprintsRouteLine").addComponent(cc.Graphics);
          line.fillColor = new cc.Color(171, 151, 119, 156);
          for (var x = x0; x <= x0 + (region.length - 1) * stopWidth; x += 11) line.rect(x, 32, 6, 2);
          line.fill();
        }
        region.forEach(function(city, i) {
          var position = x0 + i * stopWidth;
          var stop = button(rows, "footprintsStop-" + city.id, "", position, 0, stopWidth, 151, paper, function() {
            void _this.select(city);
          }, ink, 0);
          var selected = city.id === _this.city.id;
          _this.drawStation(stop, city, selected);
          title(stop, "footprintsStopName", city.name, 0, -19, 24, stopWidth - 7, selected ? moss : ink);
          title(stop, "footprintsStopStatus", _this.cityStatus(city), 0, -51, 19, stopWidth - 7, selected ? moss : ink);
        });
        var scroll = scrollNode.addComponent(cc.ScrollView);
        scroll.content = rows;
        scroll.horizontal = true;
        scroll.vertical = false;
        scroll.elastic = false;
        scroll.inertia = true;
        scroll.brake = .82;
        var maxOffset = span - viewWidth;
        var clampOffset = function(value) {
          return Math.max(0, Math.min(maxOffset, value));
        };
        var journey = (null === (_a = this.departure) || void 0 === _a ? void 0 : _a.id) === this.city.id ? this.departure : null;
        var centeredOffset = (focusIndex + .5) * stopWidth - viewWidth / 2;
        var initialOffset = clampOffset(journey || null == previousPosition ? centeredOffset : previousPosition * stopWidth);
        var targetOffset = initialOffset > 0 ? initialOffset : null;
        var visibleOffset = function() {
          return clampOffset(-scroll.getScrollOffset().x);
        };
        var offset = function() {
          return null !== targetOffset && void 0 !== targetOffset ? targetOffset : visibleOffset();
        };
        var veil = Math.min(48, .085 * viewWidth);
        var leftFade = FootprintsArtwork_1.fade(board, veil, 126, -(viewWidth - veil) / 2, head - 119, paper, "right", 255);
        var rightFade = FootprintsArtwork_1.fade(board, veil, 126, (viewWidth - veil) / 2, head - 119, paper, "left", 255);
        var arrowX = (width - gutter) / 2;
        var previous = this.routeArrow(board, -1, arrowX, head - 119, gutter, function() {
          return shift(-1);
        });
        var next = this.routeArrow(board, 1, arrowX, head - 119, gutter, function() {
          return shift(1);
        });
        var fadeDistance = Math.min(24, stopWidth / 4);
        var endMargin = Math.max(0, (stopWidth - 74) / 2);
        var updateArrow = function(arrow, edgeFade, remaining, targetRemaining) {
          var clipped = remaining - endMargin;
          var opacity = clipped <= .5 ? 0 : Math.round(255 * Math.min(1, clipped / fadeDistance));
          edgeFade.opacity = opacity;
          arrow.opacity = opacity;
          arrow.active = opacity > 0;
          arrow.getComponent(cc.Button).interactable = opacity > 0 && targetRemaining > .5;
        };
        var refreshArrows = function() {
          var position = visibleOffset();
          var target = null !== targetOffset && void 0 !== targetOffset ? targetOffset : position;
          updateArrow(previous, leftFade, position, target);
          updateArrow(next, rightFade, maxOffset - position, maxOffset - target);
        };
        var moveTo = function(target) {
          var destination = clampOffset(target);
          if (Math.abs(destination - offset()) < .5) return;
          targetOffset = destination;
          scroll.scrollToOffset(cc.v2(destination, 0), .42);
          refreshArrows();
        };
        var shift = function(direction) {
          return moveTo(offset() + 3 * direction * stopWidth);
        };
        this.route = {
          region: this.browsingRegion,
          focusId: focusId,
          stopWidth: stopWidth,
          offset: offset
        };
        scrollNode.on("scrolling", refreshArrows);
        var centered = function() {
          if (!journey || _this.departure !== journey) return;
          journey.centered = true;
          _this.finishDeparture();
        };
        scrollNode.on("scroll-ended", function() {
          targetOffset = null;
          refreshArrows();
          centered();
        });
        scrollNode.on(cc.Node.EventType.TOUCH_START, function() {
          targetOffset = null;
          refreshArrows();
        }, this, true);
        refreshArrows();
        if (journey) {
          var start_1 = journey.region === this.browsingRegion ? clampOffset(journey.stops * stopWidth) : 0;
          var destination_1 = initialOffset;
          this.scheduleOnce(function() {
            if (!cc.isValid(scrollNode, true) || _this.departure !== journey) return;
            scroll.scrollToOffset(cc.v2(journey.centered ? destination_1 : start_1, 0));
            if (journey.centered || Math.abs(destination_1 - start_1) < .5) {
              centered();
              return;
            }
            targetOffset = destination_1;
            scroll.scrollToOffset(cc.v2(destination_1, 0), .64);
            refreshArrows();
          }, 0);
        } else null !== targetOffset && this.scheduleOnce(function() {
          if (!cc.isValid(scrollNode, true) || null === targetOffset) return;
          var destination = cc.v2(targetOffset, 0);
          if (null === previousPosition) scroll.scrollToOffset(destination, .38); else {
            targetOffset = null;
            scroll.scrollToOffset(destination);
            refreshArrows();
          }
        }, 0);
      };
      FootprintsPanel.prototype.routeFor = function(region) {
        return this.routes.find(function(route) {
          return route.region === region;
        });
      };
      FootprintsPanel.prototype.canOpenRoute = function(region) {
        var route = this.routeFor(region);
        if (!route || route.unlocked) return true;
        UIManager_1.uimanager.showToast("\u8bf7\u5148\u63a2\u7d22\u5b8c" + (route.blockedBy || this.routes[0].region) + "\u98ce\u5149");
        return false;
      };
      FootprintsPanel.prototype.chooseRoute = function(route) {
        var _this = this;
        if (this.exploring || this.busy || this.departure || !this.canOpenRoute(route.region)) return;
        if (route.region === this.browsingRegion) return;
        var destinations = this.cities.filter(function(city) {
          return city.region === route.region && city.available;
        });
        var first = destinations.find(function(city) {
          return city.id === _this.activeId;
        }) || destinations[0];
        if (route.ready && first) void this.select(first); else {
          this.browsingRegion = route.region;
          this.renderHud(true);
          this.playQuote(false);
        }
      };
      FootprintsPanel.prototype.renderRouteTabs = function(parent, y, outerWidth) {
        var _this = this;
        var height = 58;
        var rail = UIManager_1.uimanager.createRect(parent, "footprintsRouteTabRail", outerWidth, height + 8, new cc.Color(222, 209, 187), 255, 18, 0, y);
        var strip = child(rail, "footprintsRouteTabs");
        var width = outerWidth - 12;
        strip.setContentSize(width, height);
        strip.addComponent(cc.Mask).type = cc.Mask.Type.RECT;
        var content = child(strip, "content");
        var pitch = Math.min(132, width / 5.45);
        var span = Math.max(width, this.routes.length * pitch);
        content.setContentSize(span, height);
        content.x = (span - width) / 2;
        var selected = this.routes.findIndex(function(route) {
          return route.region === _this.browsingRegion;
        });
        this.routes.forEach(function(route, index) {
          var active = index === selected;
          var tabWidth = pitch - 7;
          var tab = button(content, "footprintsRouteTab-" + route.region, "", -span / 2 + (index + .5) * pitch, 0, tabWidth, 52, paper, function() {
            return _this.chooseRoute(route);
          }, ink, 0);
          var face = tab.addComponent(cc.Graphics);
          face.fillColor = active ? new cc.Color(53, 91, 80) : route.unlocked ? new cc.Color(226, 235, 214) : new cc.Color(244, 233, 213);
          face.strokeColor = active ? new cc.Color(42, 76, 66) : route.unlocked ? new cc.Color(119, 148, 119) : new cc.Color(183, 159, 128);
          face.lineWidth = 1.8;
          face.roundRect(-tabWidth / 2, -26, tabWidth, 52, 13);
          face.fill();
          face.stroke();
          active && UIManager_1.uimanager.createRect(tab, "footprintsRouteTabIndicator", 30, 4, new cc.Color(236, 188, 129), 255, 2, 0, -17);
          title(tab, "label", route.region, route.unlocked ? 0 : -10, active ? 3 : 0, 19, pitch - (route.unlocked ? 8 : 29), active ? cream : route.unlocked ? new cc.Color(46, 86, 73) : ink);
          if (!route.unlocked) {
            var lock = child(tab, "footprintsRouteTabLock");
            var glyph = FootprintsLock_1.createLockGlyph(lock);
            glyph.setScale(.29);
            glyph.setPosition(pitch / 2 - 20, 0);
          }
        });
        var scroll = strip.addComponent(cc.ScrollView);
        scroll.content = content;
        scroll.horizontal = true;
        scroll.vertical = false;
        scroll.elastic = false;
        scroll.brake = .78;
        var clamp = function(offset) {
          return Math.max(0, Math.min(span - width, offset));
        };
        var target = clamp(Math.max((selected + 1) * pitch - width, Math.min(selected * pitch, this.routeTabOffset)));
        this.routeTabOffset = target;
        target && scroll.scrollToOffset(cc.v2(target, 0));
        strip.on("scrolling", function() {
          _this.routeTabOffset = clamp(-scroll.getScrollOffset().x);
        });
      };
      FootprintsPanel.prototype.routeArrow = function(parent, direction, x, y, width, onTap) {
        var arrow = button(parent, direction < 0 ? "footprintsRoutePrevious" : "footprintsRouteNext", "", direction * x, y, width, 104, paper, onTap, ink, 0);
        var face = UIManager_1.uimanager.createRect(arrow, "footprintsRouteArrowFace", Math.min(43, width - 6), 60, new cc.Color(219, 229, 208), 255, 17);
        var glyph = child(face, "footprintsRouteChevron").addComponent(cc.Graphics);
        glyph.lineCap = cc.Graphics.LineCap.ROUND;
        glyph.lineJoin = cc.Graphics.LineJoin.ROUND;
        glyph.strokeColor = new cc.Color(64, 98, 79);
        glyph.lineWidth = 3.4;
        glyph.moveTo(-4 * direction, 10);
        glyph.lineTo(5 * direction, 0);
        glyph.lineTo(-4 * direction, -10);
        glyph.stroke();
        return arrow;
      };
      FootprintsPanel.prototype.drawStation = function(stop, city, selected) {
        var _this = this;
        var _a;
        var face = child(stop, "footprintsStopRing");
        face.y = 33;
        var owned = city.available && city.owned && city.total > 0;
        if (owned) {
          var stamp = face.addComponent(cc.Sprite);
          stamp.sizeMode = cc.Sprite.SizeMode.CUSTOM;
          stamp.spriteFrame = AssetLoader_1.getSpriteFrame("home", AssetLoader_1.ASSET_PATHS.home.footprintRosette);
          face.setContentSize(74, 74);
        }
        var pen = child(face, "stationProgress").addComponent(cc.Graphics);
        var fraction = owned ? Math.min(1, city.count / city.total) : 0;
        var ringWidth = owned ? 8 : 3.5;
        var centerX = owned ? -1.15 : 0;
        var centerY = owned ? -.7 : 0;
        pen.node.setPosition(centerX, centerY);
        var r = owned ? 22.75 - ringWidth / 2 : 13;
        var paint = function(progress) {
          pen.clear();
          pen.lineCap = cc.Graphics.LineCap.ROUND;
          if (!owned) {
            pen.fillColor = paper;
            pen.circle(0, 0, r);
            pen.fill();
          }
          pen.lineWidth = ringWidth;
          pen.strokeColor = new cc.Color(202, 177, 132);
          if (city.available) {
            pen.circle(0, 0, r);
            pen.stroke();
          } else for (var i = 0; i < 10; i++) {
            pen.arc(0, 0, r, i * Math.PI / 5, (i + .4) * Math.PI / 5, true);
            pen.stroke();
          }
          if (progress > 0) {
            pen.strokeColor = new cc.Color(94, 132, 84);
            progress >= 1 ? pen.circle(0, 0, r) : pen.arc(0, 0, r, Math.PI / 2, Math.PI / 2 - 2 * Math.PI * progress, false);
            pen.stroke();
          }
        };
        paint(fraction);
        owned && 1 === fraction && MoodArt_1.footprintStar(face, centerX, centerY, 24);
        if (selected) {
          var offset = 1 === fraction ? 24 : 0;
          UIManager_1.uimanager.createRect(face, "footprintsStopDot", 15, 15, moss, 255, 8, centerX + offset, centerY - offset);
        } else if (!city.available) {
          var press_1 = UIManager_1.uimanager.createRect(face, "stationPress", 13, 13, moss, 255, 7);
          press_1.active = false;
          stop.on(cc.Node.EventType.TOUCH_START, function() {
            press_1.active = true;
          });
          var release = function() {
            press_1.active = false;
          };
          stop.on(cc.Node.EventType.TOUCH_END, release);
          stop.on(cc.Node.EventType.TOUCH_CANCEL, release);
        }
        var reduced = "undefined" !== typeof window && (null === (_a = window.matchMedia) || void 0 === _a ? void 0 : _a.call(window, "(prefers-reduced-motion: reduce)").matches);
        if (!selected || !owned || reduced || Date.now() - this.ringStarted >= 500 || fraction <= this.ringFrom) return;
        var tick = function() {
          var elapsed = Math.min(1, (Date.now() - _this.ringStarted) / 500);
          paint(_this.ringFrom + (fraction - _this.ringFrom) * (1 - Math.pow(1 - elapsed, 3)));
          if (1 === elapsed) {
            _this.unschedule(tick);
            _this.ringTick = null;
          }
        };
        this.ringTick = tick;
        tick();
        this.schedule(tick, 0);
      };
      FootprintsPanel.prototype.cityStatus = function(city) {
        if (!city.available) return "\u5f85\u5f00\u653e";
        if (!city.owned) return "\u5f85\u89e3\u9501";
        if (city.trialOnly) return "\u8bd5\u73a9\u9884\u89c8";
        if (city.total > 0 && city.count >= city.total) return "\u5df2\u70b9\u4eae";
        return city.count + "/" + city.total;
      };
      FootprintsPanel.prototype.playQuote = function(restart) {
        var _this = this;
        this.captionTick && this.unschedule(this.captionTick);
        if (!this.quote || this.exploring) return;
        var quote = this.quote;
        var copy = this.city.caption || "\u5f85\u5f00\u653e";
        if (!this.city.caption) {
          quote.string = copy;
          return;
        }
        !restart && this.captionAt || (this.captionAt = Date.now() + 1e3);
        this.captionTick = function() {
          var elapsed = Date.now() - _this.captionAt;
          var count = elapsed < 0 ? 0 : Math.min(copy.length, 1 + Math.floor(elapsed / 85));
          quote.string = copy.slice(0, count);
          (count >= copy.length || !cc.isValid(quote.node, true)) && _this.unschedule(_this.captionTick);
        };
        this.schedule(this.captionTick, .075);
        this.captionTick();
      };
      FootprintsPanel.prototype.updateValues = function() {
        var _this = this;
        var _a, _b, _c, _d;
        var beans = (null === (_a = this.account) || void 0 === _a ? void 0 : _a.moodBeanBalance) || 0;
        this.walletLabels.forEach(function(label) {
          label.string = String(beans);
        });
        var hint = (null === (_b = this.city) || void 0 === _b ? void 0 : _b.owned) ? this.city.trialOnly && !this.city.total ? "\u8bd5\u73a9\u9884\u89c8" : "\u5df2\u70b9\u4eae " + this.city.count + " / " + this.city.total : "";
        this.progressLabels.forEach(function(label) {
          label.string = hint;
        });
        var tip = null === (_c = this.exploreHud) || void 0 === _c ? void 0 : _c.getChildByName("footprintsTip");
        tip && (tip.active = !this.isCityComplete());
        var price = null === (_d = this.action) || void 0 === _d ? void 0 : _d.getChildByName("footprintsCityPrice");
        price && (price.color = beans >= this.city.entryCost ? moss : maroon);
        this.markers.forEach(function(marker, id) {
          var _a, _b;
          var cost = null === (_b = null === (_a = _this.canvas) || void 0 === _a ? void 0 : _a.data.prices) || void 0 === _b ? void 0 : _b[id];
          if (void 0 === cost) return;
          var enough = beans >= cost;
          if (marker.price) {
            marker.price.string = String(cost);
            marker.price.node.color = enough ? moss : maroon;
          }
          if (_this.purchases.some(function(item) {
            return item.offer.id === id;
          })) return;
          if (marker.affordable === enough) return;
          marker.affordable = enough;
          cc.Tween.stopAllByTarget(marker.glyph);
          marker.glyph.angle = 0;
          enough && cc.tween(marker.glyph).repeatForever(cc.tween().delay(2.5).to(.12, {
            angle: -6
          }).to(.13, {
            angle: 6
          }).to(.13, {
            angle: -3
          }).to(.12, {
            angle: 0
          })).start();
        });
      };
      FootprintsPanel.prototype.travel = function() {
        var _a;
        return __awaiter(this, void 0, Promise, function() {
          var city_1, entryCost, x, canvas, city, result, error_2, data;
          var _this = this;
          return __generator(this, function(_b) {
            switch (_b.label) {
             case 0:
              if (this.loading || this.busy || !this.canvas) return [ 2 ];
              if (this.city.owned) {
                city_1 = this.city;
                if (!this.canvas.full) return [ 2 ];
                this.changed = this.changed || this.activeId !== city_1.id;
                this.activeId = city_1.id;
                this.routeFocus = "";
                this.toggleScene(true);
                void CloudService_1.cloudService.visitFootprintsCity(city_1.id).catch(function() {});
                return [ 2 ];
              }
              entryCost = this.city.entryCost;
              if (void 0 === entryCost) return [ 2 ];
              if (((null === (_a = this.account) || void 0 === _a ? void 0 : _a.moodBeanBalance) || 0) < entryCost) {
                cc.Tween.stopAllByTarget(this.action);
                x = this.area.side - this.action.width / 2;
                cc.tween(this.action).to(.075, {
                  x: x - 11
                }).to(.075, {
                  x: x + 10
                }).to(.075, {
                  x: x - 5
                }).to(.075, {
                  x: x
                }).start();
                UIManager_1.uimanager.showToast("\u5f00\u5fc3\u8c46\u4e0d\u8db3\uff0c\u5feb\u53bb\u6536\u96c6\u5427", 1.3);
                return [ 2 ];
              }
              canvas = this.canvas;
              city = this.city;
              this.busy = true;
              _b.label = 1;

             case 1:
              _b.trys.push([ 1, 4, , 7 ]);
              return [ 4, this.loadArt(canvas) ];

             case 2:
              _b.sent();
              if (!this.alive() || canvas !== this.canvas) return [ 2 ];
              return [ 4, CloudService_1.cloudService.unlockFootprintsCity(city.id, entryCost) ];

             case 3:
              result = _b.sent();
              if (!this.alive() || canvas !== this.canvas) {
                this.onProfile(result.profile);
                return [ 2 ];
              }
              Object.assign(canvas.data, result);
              result.routes && (this.routes = result.routes);
              city.owned = true;
              this.changed = true;
              this.accept(result.profile);
              this.renderHud();
              this.playQuote(false);
              cc.tween(canvas.veil).to(.82, {
                opacity: 0
              }, {
                easing: "sineOut"
              }).call(function() {
                cc.isValid(canvas.veil, true) && (canvas.veil.active = false);
                _this.busy = false;
              }).start();
              return [ 2 ];

             case 4:
              error_2 = _b.sent();
              if (!(this.alive() && canvas === this.canvas)) return [ 3, 6 ];
              UIManager_1.uimanager.showToast((null === error_2 || void 0 === error_2 ? void 0 : error_2.message) || "\u57ce\u5e02\u89e3\u9501\u6682\u672a\u786e\u8ba4");
              if (!("FOOTPRINT_PRICE_CHANGED" === (null === error_2 || void 0 === error_2 ? void 0 : error_2.businessCode))) return [ 3, 6 ];
              return [ 4, CloudService_1.cloudService.getFootprintsCity(city.id).catch(function() {
                return null;
              }) ];

             case 5:
              data = _b.sent();
              if (data && this.alive() && canvas === this.canvas) {
                city.entryCost = data.entryCost;
                city.owned = data.owned;
                Object.assign(canvas.data, data);
                canvas.veil.active = !data.owned;
                this.accept(data.profile);
                this.renderAction();
              }
              _b.label = 6;

             case 6:
              return [ 3, 7 ];

             case 7:
              this.busy = false;
              return [ 2 ];
            }
          });
        });
      };
      FootprintsPanel.prototype.toggleScene = function(exploring) {
        if (!this.canvas || this.exploring === exploring) return;
        if (!exploring) {
          this.clearCompletion();
          if (this.showEarnedProgress) {
            this.ringStarted = Date.now();
            this.showEarnedProgress = false;
          }
          this.renderHud(true, true);
        }
        this.exploring = exploring;
        this.captionTick && this.unschedule(this.captionTick);
        if (!exploring) {
          this.clearMarkers();
          this.openings.forEach(function(_a) {
            var finish = _a.finish;
            return finish();
          });
        }
        this.renderHudLayout(exploring);
        if (exploring) {
          this.updateMarkers();
          this.preloadNext(this.canvas);
          this.isCityComplete() && !this.openings.size && this.showCompletion(false);
        } else this.playQuote(true);
      };
      FootprintsPanel.prototype.renderHudLayout = function(exploring) {
        this.applyMode(true);
        var art = this.canvas.art;
        cc.Tween.stopAllByTarget(art);
        cc.tween(art).to(.72, {
          scale: this.fit * (exploring ? 1.012 : 1)
        }, {
          easing: "sineOut"
        }).start();
      };
      FootprintsPanel.prototype.isCityComplete = function(city) {
        void 0 === city && (city = this.city);
        return !!(null === city || void 0 === city ? void 0 : city.owned) && city.total > 0 && city.count >= city.total;
      };
      FootprintsPanel.prototype.nextCity = function() {
        var _this = this;
        var _a;
        var index = this.cities.findIndex(function(city) {
          var _a;
          return city.id === (null === (_a = _this.city) || void 0 === _a ? void 0 : _a.id);
        });
        var next = index < 0 ? null : this.cities[index + 1];
        return next && false !== (null === (_a = this.routeFor(next.region)) || void 0 === _a ? void 0 : _a.unlocked) ? next : null;
      };
      FootprintsPanel.prototype.setCompletionShield = function(enabled) {
        if (!enabled) {
          remove(this.completionShield);
          this.completionShield = null;
          return;
        }
        if (this.completionShield) return;
        var shield = child(UIManager_1.uimanager.getLayer("inputShield"), "footprintsCompletionShield");
        shield.setContentSize(cc.winSize.width, cc.winSize.height);
        shield.addComponent(cc.BlockInputEvents);
        this.completionShield = shield;
      };
      FootprintsPanel.prototype.celebrate = function(canvas) {
        return __awaiter(this, void 0, Promise, function() {
          var offers, decorations, _3;
          var _this = this;
          return __generator(this, function(_a) {
            switch (_a.label) {
             case 0:
              this.setCompletionShield(true);
              _a.label = 1;

             case 1:
              _a.trys.push([ 1, 3, , 4 ]);
              offers = __spreadArrays(canvas.data.scene.unlocks).sort(function(a, b) {
                return a.paintOrder - b.paintOrder;
              });
              return [ 4, Promise.all(offers.map(function(offer) {
                return _this.addElement(canvas, offer);
              })) ];

             case 2:
              _a.sent();
              if (!this.alive() || this.canvas !== canvas || !this.exploring) return [ 2 ];
              decorations = offers.map(function(offer) {
                return canvas.painted.get(offer.id);
              }).filter(Boolean);
              decorations.forEach(function(node) {
                cc.Tween.stopAllByTarget(node);
                node.opacity = 255;
              });
              this.showCompletion(true, decorations);
              return [ 3, 4 ];

             case 3:
              _3 = _a.sent();
              this.setCompletionShield(false);
              this.busy = false;
              this.alive() && this.canvas === canvas && this.exploring && this.showCompletion(false);
              return [ 3, 4 ];

             case 4:
              return [ 2 ];
            }
          });
        });
      };
      FootprintsPanel.prototype.showCompletion = function(animate, decorations) {
        var _this = this;
        void 0 === decorations && (decorations = []);
        var copy = this.city.completionQuote || "\u8d70\u5230\u8fd9\u91cc\uff0c\u5df2\u7ecf\u5f88\u4e86\u4e0d\u8d77\u4e86\u3002\n\u6b47\u4e00\u6b47\uff0c\u518d\u6162\u6162\u51fa\u53d1\u3002";
        this.exploreHud.getChildByName("footprintsTip").active = false;
        this.completion = new FootprintsCompletion_1.FootprintsCompletion(this.node, this.canvas.root, copy, decorations, !!this.nextCity(), animate);
        this.layoutCompletion();
        if (!animate) {
          this.revealCompletionButtons(false);
          return;
        }
        this.completionTick = function(dt) {
          if (!_this.completion.advance(dt, _this.area)) return;
          _this.unschedule(_this.completionTick);
          _this.completionTick = null;
          _this.revealCompletionButtons(true);
        };
        this.schedule(this.completionTick);
      };
      FootprintsPanel.prototype.revealCompletionButtons = function(animate) {
        var _this = this;
        var hasNext = !!this.nextCity();
        var view = FootprintsCompletion_1.completionFooter(this.area, hasNext);
        var nodes = [];
        if (hasNext) {
          this.continueButton = button(this.node, "footprintsContinue", "\u7ee7\u7eed\u51fa\u53d1", 0, 0, view.buttonWidth, view.buttonHeight, cream, function() {
            return _this.continueJourney();
          });
          nodes.push(this.continueButton);
        }
        this.exploreShare = shareButton(this.node, "footprintsExploreShare", 0, 0, view.buttonWidth, view.buttonHeight, function() {
          void _this.shareCity();
        }, this.continueButton);
        nodes.push(this.exploreShare);
        nodes.forEach(function(node) {
          node.zIndex = 8;
        });
        this.layoutCompletion();
        if (!animate) return;
        nodes.forEach(function(node) {
          node.opacity = 0;
          node.getComponent(cc.Button).interactable = false;
          var fadeIn = cc.tween(node).to(.34, {
            opacity: 255
          }, {
            easing: "sineOut"
          });
          node === _this.exploreShare && fadeIn.call(function() {
            nodes.forEach(function(item) {
              item.getComponent(cc.Button).interactable = true;
            });
            _this.busy = false;
            _this.setCompletionShield(false);
          });
          fadeIn.start();
        });
      };
      FootprintsPanel.prototype.layoutCompletion = function() {
        var _a, _b, _c;
        var area = this.area;
        null === (_a = this.completion) || void 0 === _a ? void 0 : _a.layout(area);
        var view = FootprintsCompletion_1.completionFooter(area, !!this.continueButton);
        null === (_b = this.continueButton) || void 0 === _b ? void 0 : _b.setPosition(area.x + view.buttonX, area.y + view.continueY);
        null === (_c = this.exploreShare) || void 0 === _c ? void 0 : _c.setPosition(area.x + view.buttonX, area.y + view.shareY);
      };
      FootprintsPanel.prototype.clearCompletion = function() {
        var _a, _b;
        this.completionTick && this.unschedule(this.completionTick);
        this.completionTick = null;
        null === (_a = this.completion) || void 0 === _a ? void 0 : _a.dispose();
        remove(null === (_b = this.completion) || void 0 === _b ? void 0 : _b.node);
        remove(this.continueButton);
        remove(this.exploreShare);
        this.completion = null;
        this.continueButton = null;
        this.exploreShare = null;
      };
      FootprintsPanel.prototype.continueJourney = function() {
        var _this = this;
        var next = this.nextCity();
        if (this.busy || this.sharing || !this.exploring || !next || this.departure) return;
        if (!next.available) {
          UIManager_1.uimanager.showToast("\u57ce\u5e02\u5373\u5c06\u5f00\u653e");
          return;
        }
        this.setCompletionShield(true);
        var route = this.route;
        var departure = this.departure = {
          id: next.id,
          region: this.city.region,
          stops: route ? route.offset() / route.stopWidth : 0,
          centered: false
        };
        [ this.completion.node, this.continueButton, this.exploreShare ].forEach(function(node) {
          cc.tween(node).to(.22, {
            opacity: 0
          }, {
            easing: "sineInOut"
          }).start();
        });
        this.scheduleOnce(function() {
          _this.toggleScene(false);
          _this.action && (_this.action.active = false);
          var share = _this.bottom.getChildByName("footprintsOverviewShare");
          share && (share.active = false);
          _this.scheduleOnce(function() {
            if (_this.departure !== departure) return;
            _this.routeFocus = next.id;
            void _this.select(next, true);
          }, .53);
        }, .22);
      };
      FootprintsPanel.prototype.finishDeparture = function() {
        var _this = this;
        var _a;
        if (!(null === (_a = this.departure) || void 0 === _a ? void 0 : _a.centered) || this.city.id !== this.departure.id || this.loading) return;
        this.departure = null;
        var action = this.action;
        if (!action) {
          this.setCompletionShield(false);
          return;
        }
        cc.tween(action).to(.38, {
          opacity: 255
        }, {
          easing: "sineInOut"
        }).call(function() {
          action.getComponent(cc.Button).interactable = true;
          _this.renderOverviewShare();
          _this.setCompletionShield(false);
        }).start();
      };
      FootprintsPanel.prototype.applyMode = function(animated) {
        var _this = this;
        var offset = -this.routeHeight - .24 * this.area.height;
        var transitioning = [ this.bottom, this.overviewTop, this.exploreHud, this.locks ];
        transitioning.forEach(function(node) {
          return cc.Tween.stopAllByTarget(node);
        });
        this.locks.active = this.exploring;
        var outgoing = this.exploring ? [ this.bottom, this.overviewTop ] : [ this.exploreHud ];
        var incoming = this.exploring ? [ this.exploreHud ] : [ this.bottom, this.overviewTop ];
        outgoing.forEach(function(node) {
          return node.pauseSystemEvents(true);
        });
        incoming.forEach(function(node) {
          return node.resumeSystemEvents(true);
        });
        if (!animated) {
          this.bottom.active = this.overviewTop.active = !this.exploring;
          this.exploreHud.active = this.exploring;
          this.bottom.y = this.exploring ? offset : 0;
          this.bottom.opacity = this.overviewTop.opacity = this.exploring ? 0 : 255;
          this.exploreHud.opacity = this.exploring ? 255 : 0;
          this.locks.opacity = 255;
          return;
        }
        this.bottom.active = this.overviewTop.active = this.exploreHud.active = true;
        if (this.exploring) {
          this.locks.opacity = 0;
          cc.tween(this.locks).delay(.23).to(.38, {
            opacity: 255
          }).start();
          cc.tween(this.bottom).to(.52, {
            y: offset,
            opacity: 0
          }, {
            easing: "sineInOut"
          }).call(function() {
            _this.bottom.active = false;
            _this.clearOverviewGlass();
          }).start();
          cc.tween(this.overviewTop).to(.22, {
            opacity: 0
          }).call(function() {
            return _this.overviewTop.active = false;
          }).start();
          cc.tween(this.exploreHud).delay(.22).to(.32, {
            opacity: 255
          }).start();
        } else {
          cc.tween(this.exploreHud).to(.2, {
            opacity: 0
          }).call(function() {
            return _this.exploreHud.active = false;
          }).start();
          cc.tween(this.bottom).to(.57, {
            y: 0,
            opacity: 255
          }, {
            easing: "sineOut"
          }).start();
          cc.tween(this.overviewTop).to(.3, {
            opacity: 255
          }).start();
        }
      };
      FootprintsPanel.prototype.updateMarkers = function(reposition) {
        var _this = this;
        void 0 === reposition && (reposition = false);
        if (!this.exploring || !this.canvas) return;
        var data = this.canvas.data;
        var available = new Set(data.available.slice(0, maximumStops));
        (reposition || this.markerAlignmentPending) && this.clearMarkers();
        this.markerAlignmentPending = false;
        var _a = data.scene.canvas, width = _a.width, height = _a.height;
        var _b = this.area, side = _b.side, top = _b.top, bottom = _b.bottom;
        var inset = Math.ceil(FootprintsMarkerLayout_1.lockWidth / 2);
        var bounds = {
          left: -side + inset,
          right: side - inset,
          bottom: bottom + 93,
          top: top - 155
        };
        var fit = 1.012 * this.fit;
        var floating = UIManager_1.uimanager.getLayer("floating").children.filter(function(node) {
          var _a;
          return node.activeInHierarchy && (null === (_a = node.getComponent(cc.Button)) || void 0 === _a ? void 0 : _a.interactable);
        }).map(function(node) {
          var rect = node.getBoundingBoxToWorld();
          var center = _this.locks.convertToNodeSpaceAR(rect.center);
          return {
            x: center.x,
            y: center.y,
            halfWidth: (rect.width + FootprintsMarkerLayout_1.lockWidth) / 2 + 6,
            halfHeight: (rect.height + FootprintsMarkerLayout_1.lockHeight) / 2 + 6
          };
        });
        var candidates = data.scene.unlocks.filter(function(offer) {
          var _a;
          return available.has(offer.id) && void 0 !== (null === (_a = data.prices) || void 0 === _a ? void 0 : _a[offer.id]);
        }).map(function(offer) {
          var target = {
            x: (offer.marker.x - width / 2) * fit,
            y: (height / 2 - offer.marker.y) * fit
          };
          return {
            offer: offer,
            spot: FootprintsMarkerLayout_1.lockAnchor(target, bounds, floating)
          };
        });
        var opening = Array.from(this.openings.values(), function(item) {
          return item.marker.spot;
        });
        var visible = FootprintsMarkerLayout_1.visibleLocks(candidates, opening);
        var ids = new Set(visible.map(function(item) {
          return item.offer.id;
        }));
        this.markers.forEach(function(marker, id) {
          if (!ids.has(id) || 0 === data.prices[id] !== (null === marker.price)) {
            remove(marker.node);
            _this.markers.delete(id);
          }
        });
        for (var _i = 0, visible_1 = visible; _i < visible_1.length; _i++) {
          var _c = visible_1[_i], offer = _c.offer, spot = _c.spot;
          var marker = this.markers.get(offer.id);
          if (marker) {
            marker.spot = spot;
            marker.node.setPosition(spot.x, spot.y);
          } else this.addMarker(offer, data.prices[offer.id], spot);
        }
        this.updateValues();
      };
      FootprintsPanel.prototype.addMarker = function(offer, priceInBeans, spot) {
        var _this = this;
        var chip = button(this.locks, "footprintLock-" + offer.id, "", spot.x, spot.y, FootprintsMarkerLayout_1.lockWidth, FootprintsMarkerLayout_1.lockHeight, cream, function() {
          return _this.buy(offer);
        }, ink, 0);
        var face = child(chip, "footprintsLockButtonFace");
        var press = UIManager_1.uimanager.addPressButton(chip, face);
        var glyph = FootprintsLock_1.createLockGlyph(face);
        var cost = child(face, "footprintsCost");
        var capsule = UIManager_1.uimanager.createRect(cost, "footprintsCostPlate", 83, 36, cream, 255, 18, 0, -39);
        var price = null;
        if (0 === priceInBeans) FootprintsLock_1.drawVideoBadge(capsule); else {
          MoodArt_1.createMoodBeanMascot(capsule, -21, 0, 27);
          price = title(cost, "footprintsPrice", String(priceInBeans), 15, -39, 22, 45);
        }
        this.markers.set(offer.id, {
          node: chip,
          glyph: glyph,
          cost: cost,
          price: price,
          spot: spot,
          affordable: false
        });
        var pending = this.purchases.some(function(item) {
          return item.offer.id === offer.id;
        });
        press.interactable = !pending;
        pending && (glyph.opacity = 168);
        chip.opacity = 0;
        cc.tween(chip).to(.18, {
          opacity: 255
        }, {
          easing: "sineOut"
        }).start();
      };
      FootprintsPanel.prototype.preloadNext = function(canvas) {
        var _a;
        var _b = canvas.data, prices = _b.prices, scene = _b.scene;
        var beans = (null === (_a = this.account) || void 0 === _a ? void 0 : _a.moodBeanBalance) || 0;
        scene.unlocks.filter(function(offer) {
          return beans >= (null === prices || void 0 === prices ? void 0 : prices[offer.id]);
        }).forEach(function(offer) {
          void canvas.scope.load(offer.layer.file).catch(function() {});
        });
      };
      FootprintsPanel.prototype.clearMarkers = function() {
        this.markers.forEach(function(marker) {
          return remove(marker.node);
        });
        this.markers.clear();
      };
      FootprintsPanel.prototype.playUnlock = function(canvas, offer, playSound) {
        var _this = this;
        var marker = this.markers.get(offer.id);
        this.markers.delete(offer.id);
        var revealing = false;
        var reveal = function() {
          if (revealing || !_this.alive() || _this.canvas !== canvas) return;
          revealing = true;
          void _this.addElement(canvas, offer, _this.exploring).then(function() {
            _this.exploring || _this.canvas !== canvas || _this.renderOverviewShare();
          }).catch(function() {});
        };
        if (!marker || !this.exploring) {
          reveal();
          return;
        }
        var node = marker.node, glyph = marker.glyph, cost = marker.cost;
        node.pauseSystemEvents(true);
        cc.Tween.stopAllByTarget(glyph);
        glyph.angle = 0;
        cc.tween(cost).to(.18, {
          opacity: 0
        }, {
          easing: "sineOut"
        }).start();
        var index = 0;
        var finish = function() {
          _this.unschedule(advance);
          _this.openings.delete(offer.id);
          remove(node);
          reveal();
          _this.exploring && _this.canvas === canvas && _this.updateMarkers();
          _this.finishUnlocks(canvas);
        };
        var advance = function() {
          if (!cc.isValid(glyph, true) || index === FootprintsLock_1.unlockLockFrames.length) {
            finish();
            return;
          }
          var pose = FootprintsLock_1.unlockLockFrames[index++];
          FootprintsLock_1.paintLockFrame(glyph, pose);
          if (pose.opens) {
            playSound && AudioManager_1.audioManager.playSound("footprintsUnlock");
            reveal();
          }
        };
        this.openings.set(offer.id, {
          marker: marker,
          finish: finish
        });
        advance();
        this.schedule(advance, FootprintsLock_1.lockFrameSeconds);
      };
      FootprintsPanel.prototype.finishUnlocks = function(canvas) {
        if (!this.alive() || this.canvas !== canvas || !this.exploring || !this.isCityComplete() || this.completion) return;
        this.setCompletionShield(true);
        if (this.openings.size || this.busy) return;
        this.busy = true;
        void this.celebrate(canvas);
      };
      FootprintsPanel.prototype.buy = function(offer) {
        var _a, _b;
        var canvas = this.canvas;
        if (!this.exploring || this.busy || !(null === canvas || void 0 === canvas ? void 0 : canvas.data.available.includes(offer.id)) || this.purchases.some(function(item) {
          return item.offer.id === offer.id;
        })) return;
        var cost = null === (_a = canvas.data.prices) || void 0 === _a ? void 0 : _a[offer.id];
        if (void 0 === cost) return;
        if (0 === cost && this.purchases.length) {
          UIManager_1.uimanager.showToast("\u8bf7\u7b49\u4e0a\u4e00\u628a\u5c0f\u9501\u6253\u5f00\u540e\u518d\u770b\u89c6\u9891");
          return;
        }
        var reserved = this.purchases.reduce(function(sum, item) {
          return sum + item.cost;
        }, 0);
        var beans = ((null === (_b = this.account) || void 0 === _b ? void 0 : _b.moodBeanBalance) || 0) - reserved;
        if (beans < cost) {
          UIManager_1.uimanager.showToast("\u8fd8\u5dee " + (cost - beans) + " \u9897\u5f00\u5fc3\u8c46", 1.3);
          return;
        }
        var marker = this.markers.get(offer.id);
        if (marker) {
          marker.node.getComponent(cc.Button).interactable = false;
          cc.Tween.stopAllByTarget(marker.glyph);
          marker.glyph.angle = 0;
          marker.glyph.opacity = 168;
        }
        this.purchases.push({
          offer: offer,
          cost: cost
        });
        1 === this.purchases.length && void this.purchaseVisible(canvas);
      };
      FootprintsPanel.prototype.purchaseVisible = function(canvas) {
        var _a, _b;
        return __awaiter(this, void 0, Promise, function() {
          var request, current, _loop_1, this_1, state_1;
          var _this = this;
          return __generator(this, function(_c) {
            switch (_c.label) {
             case 0:
              request = this.request;
              current = function() {
                return _this.alive(request) && _this.canvas === canvas;
              };
              _loop_1 = function() {
                var _a, offer, cost, cityId_1, intentId_1, watched, result, error_3, data, marker;
                return __generator(this, function(_b) {
                  switch (_b.label) {
                   case 0:
                    _a = this_1.purchases[0], offer = _a.offer, cost = _a.cost;
                    _b.label = 1;

                   case 1:
                    _b.trys.push([ 1, 6, 8, 9 ]);
                    if (canvas.data.unlocked.includes(offer.id)) return [ 2, "continue" ];
                    if ((null === (_a = canvas.data.prices) || void 0 === _a ? void 0 : _a[offer.id]) !== cost) {
                      UIManager_1.uimanager.showToast("\u4ef7\u683c\u5df2\u66f4\u65b0\uff0c\u8bf7\u786e\u8ba4\u540e\u91cd\u8bd5");
                      return [ 2, "continue" ];
                    }
                    cityId_1 = canvas.data.scene.id;
                    intentId_1 = null === (_b = canvas.data.videoReceipts) || void 0 === _b ? void 0 : _b[offer.id];
                    if (!(0 === cost && !intentId_1)) return [ 3, 3 ];
                    return [ 4, ShareReward_1.playVerifiedRewardVideo(offer.label, "footprints", function() {
                      return CloudService_1.cloudService.prepareFootprintsVideo(cityId_1, offer.id);
                    }, function(intent) {
                      return __awaiter(_this, void 0, void 0, function() {
                        return __generator(this, function(_a) {
                          switch (_a.label) {
                           case 0:
                            return [ 4, CloudService_1.cloudService.completeRewardIntent(intent) ];

                           case 1:
                            _a.sent();
                            intentId_1 = intent.intentId;
                            return [ 2 ];
                          }
                        });
                      });
                    }) ];

                   case 2:
                    watched = _b.sent();
                    if (!watched) {
                      current() && UIManager_1.uimanager.showToast("\u5b8c\u6574\u770b\u5b8c\u89c6\u9891\u5c31\u80fd\u70b9\u4eae\u8fd9\u4e2a\u88c5\u9970");
                      return [ 2, "continue" ];
                    }
                    if (!current()) return [ 2, {
                      value: void 0
                    } ];
                    canvas.data.videoReceipts[offer.id] = intentId_1;
                    _b.label = 3;

                   case 3:
                    return [ 4, canvas.scope.load(offer.layer.file) ];

                   case 4:
                    _b.sent();
                    if (!current()) return [ 2, {
                      value: void 0
                    } ];
                    return [ 4, CloudService_1.cloudService.unlockFootprintsElement(cityId_1, offer.id, cost, intentId_1) ];

                   case 5:
                    result = _b.sent();
                    if (!current()) {
                      this_1.onProfile(result.profile);
                      return [ 2, {
                        value: void 0
                      } ];
                    }
                    this_1.commitDecorations(canvas, result, offer.id);
                    this_1.playUnlock(canvas, offer, !result.duplicate);
                    this_1.updateMarkers();
                    this_1.exploring && this_1.preloadNext(canvas);
                    this_1.finishUnlocks(canvas);
                    return [ 3, 9 ];

                   case 6:
                    error_3 = _b.sent();
                    if (!current()) return [ 2, {
                      value: void 0
                    } ];
                    UIManager_1.uimanager.showToast((null === error_3 || void 0 === error_3 ? void 0 : error_3.message) || "\u89e3\u9501\u672a\u786e\u8ba4\uff0c\u8bf7\u91cd\u8bd5");
                    return [ 4, CloudService_1.cloudService.getFootprintsCity(canvas.data.scene.id).catch(function() {
                      return null;
                    }) ];

                   case 7:
                    data = _b.sent();
                    if (data && current()) {
                      this_1.commitDecorations(canvas, data);
                      this_1.updateMarkers();
                      this_1.finishUnlocks(canvas);
                    }
                    return [ 3, 9 ];

                   case 8:
                    if (current()) {
                      this_1.purchases.shift();
                      marker = this_1.markers.get(offer.id);
                      if (marker) {
                        marker.node.getComponent(cc.Button).interactable = true;
                        marker.glyph.opacity = 255;
                        marker.affordable = false;
                        this_1.updateValues();
                      }
                    }
                    return [ 7 ];

                   case 9:
                    return [ 2 ];
                  }
                });
              };
              this_1 = this;
              _c.label = 1;

             case 1:
              if (!(current() && this.purchases.length)) return [ 3, 3 ];
              return [ 5, _loop_1() ];

             case 2:
              state_1 = _c.sent();
              if ("object" === typeof state_1) return [ 2, state_1.value ];
              return [ 3, 1 ];

             case 3:
              return [ 2 ];
            }
          });
        });
      };
      FootprintsPanel.prototype.commitDecorations = function(canvas, result, revealedId) {
        var _this = this;
        Object.assign(canvas.data, result);
        result.routes && (this.routes = result.routes);
        if (this.city.count !== result.unlocked.length) {
          this.showEarnedProgress = true;
          this.ringFrom = this.city.count / Math.max(1, this.city.total);
          this.ringStarted = Date.now();
        }
        this.city.count = result.unlocked.length;
        this.changed = true;
        this.accept(result.profile);
        result.unlocked.forEach(function(id) {
          var item = canvas.data.scene.unlocks.find(function(entry) {
            return entry.id === id;
          });
          !item || id === revealedId || _this.openings.has(id) || canvas.painted.has(id) || _this.scheduleOnce(function() {
            _this.canvas === canvas && void _this.addElement(canvas, item, _this.exploring).catch(function() {});
          }, .04);
        });
      };
      FootprintsPanel.prototype.close = function() {
        this.request++;
        this.clearCompletion();
        this.setCompletionShield(false);
        this.clearCity();
        remove(this.node);
        this.onReturn(this.changed);
      };
      FootprintsPanel.prototype.onDestroy = function() {
        var _a;
        this.request++;
        this.unscheduleAllCallbacks();
        this.clearCompletion();
        this.setCompletionShield(false);
        this.clearCity();
        null === (_a = this.node.children) || void 0 === _a ? void 0 : _a.forEach(stopBranch);
      };
      FootprintsPanel = __decorate([ ccclass ], FootprintsPanel);
      return FootprintsPanel;
    }(cc.Component);
    function stopBranch(node) {
      var _a;
      cc.Tween.stopAllByTarget(node);
      null === (_a = node.children) || void 0 === _a ? void 0 : _a.forEach(stopBranch);
    }
    function showFootprints(viewport, ready, onProfile, onReturn) {
      var overlay = child(UIManager_1.uimanager.getLayer("pages"), "footprintsOverlay");
      overlay.setContentSize(cc.winSize.width, cc.winSize.height);
      overlay.addComponent(cc.BlockInputEvents);
      var panel = overlay.addComponent(FootprintsPanel);
      panel.startPanel(viewport, ready, onProfile, onReturn);
      return panel;
    }
    exports.showFootprints = showFootprints;
    cc._RF.pop();
  }, {
    "../../script/manager/AssetLoader": void 0,
    "../../script/manager/AudioManager": void 0,
    "../../script/manager/CloudService": void 0,
    "../../script/manager/ShareReward": void 0,
    "../../script/manager/UIManager": void 0,
    "../../script/zyxGame/MoodArt": void 0,
    "./FootprintsArtwork": "FootprintsArtwork",
    "./FootprintsCityShare": "FootprintsCityShare",
    "./FootprintsCompletion": "FootprintsCompletion",
    "./FootprintsLock": "FootprintsLock",
    "./FootprintsMarkerLayout": "FootprintsMarkerLayout",
    "./FootprintsMusic": "FootprintsMusic",
    "./FootprintsSceneGlass": "FootprintsSceneGlass"
  } ],
  FootprintsSceneGlass: [ function(require, module, exports) {
    "use strict";
    cc._RF.push(module, "33b58Tt1LZH2LoM+vxH+3z+", "FootprintsSceneGlass");
    "use strict";
    Object.defineProperty(exports, "__esModule", {
      value: true
    });
    exports.createSceneGlass = void 0;
    var glassTint = new cc.Color(34, 39, 58);
    var glassStyles = {
      completion: {
        name: "footprintsCompletionGlass",
        tint: .61,
        opacity: 1
      },
      overview: {
        name: "footprintsOverviewGlass",
        tint: .27,
        opacity: .7
      }
    };
    var sigma = 3;
    var padding = Math.ceil(3 * sigma);
    var kernel = Array.from({
      length: 2 * padding + 1
    }, function(_, index) {
      return Math.exp(-Math.pow(index - padding, 2) / (2 * Math.pow(sigma, 2)));
    });
    var weight = kernel.reduce(function(sum, value) {
      return sum + value;
    }, 0);
    function capture(parent, scene, x, y, width, height, pixelsPerUnit) {
      if (cc.game.renderType !== cc.game.RENDER_TYPE_WEBGL) return null;
      var texture = new cc.RenderTexture();
      var cameraNode = new cc.Node("footprintsGlassCamera");
      parent.addChild(cameraNode);
      var camera = cameraNode.addComponent(cc.Camera);
      camera.enabled = false;
      try {
        texture.initWithSize(width, height);
        camera.alignWithScreen = false;
        camera.ortho = true;
        camera.orthoSize = height / (2 * pixelsPerUnit);
        camera.farClip = 2048;
        camera.clearFlags = cc.Camera.ClearFlags.COLOR;
        camera.backgroundColor = glassTint;
        camera.targetTexture = texture;
        cameraNode.setPosition(x, y, 1024);
        camera.render(scene);
        return texture.readPixels();
      } finally {
        camera.targetTexture = null;
        cameraNode.removeFromParent();
        cameraNode.destroy();
        texture.destroy();
      }
    }
    function edge(distance, feather) {
      var t = Math.min(1, distance / feather);
      return t * t * (3 - 2 * t);
    }
    function soften(source, width, height, scale, style) {
      var stride = width + 2 * padding;
      var rows = height + 2 * padding;
      var horizontal = source ? new Float32Array(width * rows * 3) : null;
      if (horizontal) for (var y = 0; y < rows; y++) for (var x = 0; x < width; x++) {
        var pixel = 3 * (y * width + x);
        var start = 4 * (y * stride + x);
        for (var i = 0; i < kernel.length; i++) {
          var sample = start + 4 * i;
          horizontal[pixel] += source[sample] * kernel[i];
          horizontal[pixel + 1] += source[sample + 1] * kernel[i];
          horizontal[pixel + 2] += source[sample + 2] * kernel[i];
        }
      }
      var pixels = new Uint8Array(width * height * 4);
      var appearance = glassStyles[style];
      var sceneWeight = horizontal ? (1 - appearance.tint) / Math.pow(weight, 2) : 0;
      var tintWeight = horizontal ? appearance.tint : 1;
      var opacity = horizontal ? appearance.opacity : appearance.opacity * appearance.tint;
      var radius = 32 * scale;
      for (var y = 0; y < height; y++) for (var x = 0; x < width; x++) {
        var index = 4 * ((height - 1 - y) * width + x);
        var r = 0, g = 0, b = 0;
        if (horizontal) for (var i = 0; i < kernel.length; i++) {
          var sample = 3 * ((y + i) * width + x);
          r += horizontal[sample] * kernel[i];
          g += horizontal[sample + 1] * kernel[i];
          b += horizontal[sample + 2] * kernel[i];
        }
        pixels[index] = Math.round(r * sceneWeight + glassTint.r * tintWeight);
        pixels[index + 1] = Math.round(g * sceneWeight + glassTint.g * tintWeight);
        pixels[index + 2] = Math.round(b * sceneWeight + glassTint.b * tintWeight);
        var alpha = void 0;
        if ("overview" === style) alpha = edge(x + .5, 24 * scale) * edge(width - x - .5, 96 * scale) * edge(y + .5, 26 * scale) * edge(height - y - .5, 65 * scale); else {
          var cornerX = Math.max(0, Math.abs(x + .5 - width / 2) - (width / 2 - radius));
          var cornerY = Math.max(0, Math.abs(y + .5 - height / 2) - (height / 2 - radius));
          alpha = Math.max(0, Math.min(1, radius + .5 - Math.hypot(cornerX, cornerY)));
        }
        pixels[index + 3] = Math.round(alpha * ("overview" === style ? opacity : 1) * 255);
      }
      return pixels;
    }
    function createSceneGlass(parent, scene, x, y, width, height, style) {
      var pixelWidth = Math.min(320, Math.ceil(.45 * width));
      var scale = pixelWidth / width;
      var pixelHeight = Math.max(1, Math.round(height * scale));
      var source = null;
      try {
        source = capture(parent, scene, x, y, pixelWidth + 2 * padding, pixelHeight + 2 * padding, scale);
      } catch (_) {}
      var texture = new cc.Texture2D();
      texture.initWithData(soften(source, pixelWidth, pixelHeight, scale, style), cc.Texture2D.PixelFormat.RGBA8888, pixelWidth, pixelHeight);
      texture.packable = false;
      var frame = new cc.SpriteFrame(texture);
      var node = new cc.Node(glassStyles[style].name);
      parent.addChild(node);
      node.setPosition(x, y);
      var sprite = node.addComponent(cc.Sprite);
      sprite.sizeMode = cc.Sprite.SizeMode.CUSTOM;
      sprite.spriteFrame = frame;
      node.setContentSize(width, height);
      return {
        node: node,
        dispose: function() {
          cc.isValid(sprite, true) && (sprite.spriteFrame = null);
          frame.destroy();
          texture.destroy();
          if (cc.isValid(node, true)) {
            node.removeFromParent();
            node.destroy();
          }
        }
      };
    }
    exports.createSceneGlass = createSceneGlass;
    cc._RF.pop();
  }, {} ]
}, {}, [ "FootprintsArtwork", "FootprintsCityShare", "FootprintsCompletion", "FootprintsEntry", "FootprintsLock", "FootprintsMarkerLayout", "FootprintsMusic", "FootprintsPanel", "FootprintsSceneGlass" ]);