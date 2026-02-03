import { Hono } from "hono";
import { PrismaClient } from "@prisma/client";
import { verify } from "hono/jwt";
import { PrismaNeon } from '@prisma/adapter-neon';
import { Pool, neonConfig } from '@neondatabase/serverless';

export const blogRouter = new Hono<{
    Bindings: {
        DATABASE_URL: string;
        JWT_SECRET: string;
    },
    Variables: {
        userId: string
    }
}>();

blogRouter.use(async (c, next) => {
    const authHeader = c.req.header('Authorization');
    if (!authHeader) {
        c.status(401);
        return c.json({ error: "unauthorized" });
    }
    const token = authHeader.split(' ')[1] || authHeader;
    try {
        const payload = await verify(token, c.env.JWT_SECRET);
        if (!payload) {
            c.status(401);
            return c.json({ error: "unauthorized" });
        }
        // @ts-ignore
        c.set('userId', payload.id);
        await next();
    } catch (e) {
        c.status(401);
        return c.json({ error: "unauthorized" });
    }
});

blogRouter.post('/create', async (c) => {
    const userId = c.get('userId');
    const body = await c.req.json();

    neonConfig.webSocketConstructor = WebSocket;
    const pool = new Pool({ connectionString: c.env.DATABASE_URL });
    const adapter = new PrismaNeon(pool);
    const prisma = new PrismaClient({ adapter: adapter as any });

    const post = await prisma.post.create({
        data: {
            title: body.title,
            content: body.content,
            authorId: userId
        }
    });
    return c.json({
        id: post.id
    });
})

blogRouter.put('/', async (c) => {
    const userId = c.get('userId');
    const body = await c.req.json();

    neonConfig.webSocketConstructor = WebSocket;
    const pool = new Pool({ connectionString: c.env.DATABASE_URL });
    const adapter = new PrismaNeon(pool);
    const prisma = new PrismaClient({ adapter: adapter as any });

    await prisma.post.update({
        where: {
            id: body.id,
            authorId: userId
        },
        data: {
            title: body.title,
            content: body.content
        }
    });

    return c.text('updated post');
});

// --- UPDATED ROUTE: GET SINGLE BLOG ---
blogRouter.get('/one/:id', async (c) => {
    const id = c.req.param('id');
    
    neonConfig.webSocketConstructor = WebSocket;
    const pool = new Pool({ connectionString: c.env.DATABASE_URL });
    const adapter = new PrismaNeon(pool);
    const prisma = new PrismaClient({ adapter: adapter as any });

    const post = await prisma.post.findUnique({
        where: {
            id
        },
        select: { // <--- THIS TELLS PRISMA TO FETCH THE NAME
            id: true,
            title: true,
            content: true,
            author: {
                select: {
                    name: true
                }
            }
        }
    });

    return c.json(post);
})

// --- UPDATED ROUTE: GET ALL BLOGS ---
blogRouter.get('/bulk', async (c) => {
    neonConfig.webSocketConstructor = WebSocket;
    const pool = new Pool({ connectionString: c.env.DATABASE_URL });
    const adapter = new PrismaNeon(pool);
    const prisma = new PrismaClient({ adapter: adapter as any });

    const posts = await prisma.post.findMany({
        select: { // <--- THIS TELLS PRISMA TO FETCH THE NAME
            content: true,
            title: true,
            id: true,
            author: {
                select: {
                    name: true
                }
            }
        }
    });
    
    return c.json(posts);
});