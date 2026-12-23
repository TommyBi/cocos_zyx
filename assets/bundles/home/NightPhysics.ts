import { Plate, Point, PIN_SIZE, PLATE_STROKE } from './NightShapes';

// Creator 2.4 自带的 box2d-adapter 导出 b2。独立世界使用画板坐标，暂停、缩放及退出不改全局 PhysicsManager。
declare const b2: any;
const SCALE = 80;
const STEP = 1 / 120;
const GRAVITY = 24;
const DEG = 180 / Math.PI;
// 仅用于统一初始排版比例，摆动时不缩放。
export const LAYOUT_RADIUS = 396;
const vec = (p: Point) => new b2.Vec2(p.x / SCALE, p.y / SCALE);

// 按均匀薄片的有向三角形面积积分，凹多边形亦适用。
function massData(edge: Point[]) {
    let area2 = 0, x = 0, y = 0, inertia = 0;
    edge.forEach((p, i) => {
        const a = vec(p), b = vec(edge[(i + 1) % edge.length]);
        const cross = a.x * b.y - a.y * b.x;
        area2 += cross;
        x += cross * (a.x + b.x);
        y += cross * (a.y + b.y);
        inertia += cross * (a.x * a.x + a.x * b.x + b.x * b.x + a.y * a.y + a.y * b.y + b.y * b.y);
    });
    const data = new b2.MassData();
    data.mass = Math.abs(area2) / 2;
    data.center.Set(x / (3 * area2), y / (3 * area2));
    data.I = Math.abs(inertia) / 12;
    return data;
}

type BodySet = { body: any; pins: any[]; joint: any; moving: boolean };

// 把圆角采样点精简到一设计像素以内，再用引擎绘图时的 Earcut 拆分凹轮廓。
// Box2D 直接 Set 一整张凹板会取凸包，星形的缺口也会挡住方钉。
function contour(edge: Point[]): Point[] {
    const result: Point[] = [];
    const split = (start: number, end: number) => {
        const a = edge[start], b = edge[end % edge.length];
        const dx = b.x - a.x, dy = b.y - a.y;
        let furthest = -1, error = 1;
        for (let i = start + 1; i < end; i++) {
            const x = edge[i].x - a.x, y = edge[i].y - a.y;
            const t = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy)));
            const d = Math.hypot(x - t * dx, y - t * dy);
            if (d > error) { furthest = i; error = d; }
        }
        if (furthest < 0) result.push(a);
        else { split(start, furthest); split(furthest, end); }
    };
    const mid = Math.floor(edge.length / 2);
    split(0, mid);
    split(mid, edge.length);
    return result;
}

function attach(body: any, shape: any, depth: number, owner: number): void {
    const fixture = new b2.FixtureDef();
    fixture.shape = shape;
    fixture.filter.categoryBits = fixture.filter.maskBits = 1 << depth;
    // 同一块板和自己的钉子只通过关节相连。
    fixture.filter.groupIndex = -1 - owner;
    fixture.friction = .32;
    fixture.restitution = .14;
    body.CreateFixture(fixture);
}

export class NightPhysics {
    private world = new b2.World(new b2.Vec2(0, -GRAVITY));
    private bodies: BodySet[] = [];
    private elapsed = 0;

    constructor(private plates: Plate[]) {
        this.append();
    }

    // 新层仅向已有物理世界添加刚体，保留上层正在摆动的关节和碰撞。
    append(): void {
        for (let i = this.bodies.length; i < this.plates.length; i++) {
            const plate = this.plates[i];
            const def = new b2.BodyDef();
            def.position.Copy(vec(plate));
            def.angle = plate.angle / DEG;
            def.angularDamping = 2.3;
            const body = this.world.CreateBody(def);
            const points = contour(plate.edge);
            const xy: number[] = [];
            points.forEach(p => xy.push(p.x, p.y));
            const triangles: number[] = (cc.Graphics as any).earcut(xy);
            for (let j = 0; j < triangles.length; j += 3) {
                const polygon = new b2.PolygonShape();
                polygon.Set(triangles.slice(j, j + 3).map(k => vec(points[k])));
                polygon.m_radius = PLATE_STROKE / 2 / SCALE;
                attach(body, polygon, plate.depth, i);
            }

            const pins = plate.pins.map(p => {
                const anchor = new b2.BodyDef();
                body.GetWorldPoint(vec(p), anchor.position);
                const pin = this.world.CreateBody(anchor);
                // 与绘制时的圆角方钉一致，直边核心加圆角半径。固定在画板上，取走时销毁。
                const square = new b2.PolygonShape();
                const core = 15 * PIN_SIZE / 64 / SCALE;
                square.SetAsBox(core, core);
                square.m_radius = 18 * PIN_SIZE / 64 / SCALE;
                attach(pin, square, plate.depth, i);
                return pin;
            });
            this.bodies.push({ body, pins, joint: null, moving: false });
        }
    }

    // 刚体坐标跟随盘面，重力反向旋转，保证画面里的纸片始终向屏幕下方落。
    setDiscAngle(degrees: number): void {
        const radians = degrees / DEG;
        this.world.SetGravity(new b2.Vec2(-GRAVITY * Math.sin(radians), -GRAVITY * Math.cos(radians)), true);
    }

    // 点按时查询完整的方钉碰撞体。上层板的边、圆角和方钉都参与，半透明也挡住下层。
    coveringPin(index: number, pin: number): number {
        const target = this.bodies[index].pins[pin];
        const square = target.GetFixtureList().GetShape();
        const transform = target.GetTransform();
        const overlaps = (body: any) => {
            if (!body) return false;
            for (let f = body.GetFixtureList(); f; f = f.GetNext()) {
                if (b2.TestOverlapShape(square, 0, f.GetShape(), 0, transform, body.GetTransform())) return true;
            }
            return false;
        };
        return this.bodies.findIndex((s, i) => s && this.plates[i].depth < this.plates[index].depth
            && (overlaps(s.body) || s.pins.some(overlaps)));
    }

    // 融化时整片消失，没有自由落体阶段，也不能留下看不见的遮挡。
    dissolve(index: number): void {
        const state = this.bodies[index];
        if (!state) return;
        if (state.joint) this.world.DestroyJoint(state.joint);
        for (const pin of state.pins) if (pin) this.world.DestroyBody(pin);
        this.world.DestroyBody(state.body);
        this.bodies[index] = null;
    }

    release(index: number, left: number[]): void {
        const state = this.bodies[index];
        const { body, pins, joint } = state;
        if (joint) {
            this.world.DestroyJoint(joint);
            state.joint = null;
        }
        pins.forEach((pin, j) => {
            if (pin && !left.includes(j)) {
                this.world.DestroyBody(pin);
                pins[j] = null;
            }
        });
        // 两钉及以上的板仍作为静态刚体挡住同层的运动板。
        if (left.length >= 2) return;
        const plate = this.plates[index];
        if (!state.moving) {
            body.SetType(b2.BodyType.b2_dynamicBody);
            body.SetMassData(massData(plate.edge));
            state.moving = true;
        }
        if (left.length === 1) {
            const pin = pins[left[0]];
            const def = new b2.RevoluteJointDef();
            def.Initialize(pin, body, pin.GetPosition());
            // 仅由最后一块心情块悬挂，圆盘的装饰线不参与碰撞或限位。
            state.joint = this.world.CreateJoint(def);
            body.SetAngularVelocity(plate.pins[left[0]].x > 0 ? .45 : -.45);
        } else {
            body.SetAwake(true);
            body.SetAngularDamping(.35);
            if (Math.abs(body.GetAngularVelocity()) < .35) body.SetAngularVelocity(plate.x < 0 ? -.62 : .62);
        }
    }

    step(dt: number, update: (i: number, x: number, y: number, angle: number, removed: boolean) => void): void {
        if (!this.bodies.some(state => state && state.moving)) return;
        this.elapsed += Math.min(dt, .1);
        while (this.elapsed >= STEP) {
            this.world.Step(STEP, 8, 4);
            this.elapsed -= STEP;
        }
        this.bodies.forEach((state, i) => {
            if (!state || !state.moving) return;
            const { body, joint } = state;
            const p = body.GetPosition(), x = p.x * SCALE, y = p.y * SCALE;
            const removed = !joint && Math.hypot(x, y) > 670;
            update(i, x, y, body.GetAngle() * DEG, removed);
            if (removed) {
                this.world.DestroyBody(body);
                this.bodies[i] = null;
            }
        });
    }
}
