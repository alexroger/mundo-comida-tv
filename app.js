import express from 'express'
import {start} from './server.mjs'
import {dir} from './paths.mjs'
const app=express()
app.disable('x-powered-by')
start(dir,app)
