import { Hono } from "hono";
import { PrismaClient } from '@prisma/client'
import { withAccelerate } from '@prisma/extension-accelerate'
import { sign } from 'hono/jwt'
import { PrismaNeon } from '@prisma/adapter-neon'
import { Pool } from '@neondatabase/serverless'
import z from "zod";

const signupInput = z.object({
    email: z.string().email(),
    password: z.string().min(6),
    name: z.string().optional()
})

const signinInput = z.object({
    email: z.string().email(),
    password: z.string().min(6)
})

export const userRouter = new Hono<{
    Bindings: {
        DATABASE_URL: string;
        JWT_SECRET: string;
    }
}>();

userRouter.post('/signup', async (c) => {
    const body = await c.req.json();
    const { success } = signupInput.safeParse(body);
    if (!success) {
        c.status(411);
        return c.json({
            message: "Inputs not correct"
        })
    }

    try {
        // FIXED: Removed the manual WebSocket assignment that was causing the 'bind' error.
        // We let the library auto-detect the environment.
        const pool = new Pool({ connectionString: c.env.DATABASE_URL })
        const adapter = new PrismaNeon(pool as any)
        const prisma = new PrismaClient({ adapter: adapter as any })

        const user = await prisma.user.create({
            data: {
                email: body.email,
                password: body.password,
                name: body.name
            }
        })
        const jwt = await sign({
            id: user.id
        }, c.env.JWT_SECRET);

        return c.text(jwt)
    } catch(e: any) {
        console.log(e);
        c.status(411);
        return c.text('User already exists or DB error: ' + e.message)
    }
})

userRouter.post('/signin', async (c) => {
    const body = await c.req.json();
    const { success } = signinInput.safeParse(body);
    if (!success) {
        c.status(411);
        return c.json({
            message: "Inputs not correct"
        })
    }

    try {
        // FIXED: Removed manual WebSocket assignment
        const pool = new Pool({ connectionString: c.env.DATABASE_URL })
        const adapter = new PrismaNeon(pool as any)
        const prisma = new PrismaClient({ adapter: adapter as any })

        const user = await prisma.user.findFirst({
            where: {
                email: body.email,
                password: body.password,
            }
        })
        if (!user) {
            c.status(403);
            return c.json({
                message: "Incorrect creds"
            })
        }
        const jwt = await sign({
            id: user.id
        }, c.env.JWT_SECRET);

        return c.json({ jwt });
    } catch(e) {
        c.status(411);
        return c.text('Invalid')
    }
})