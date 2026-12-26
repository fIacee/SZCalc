import {calculate} from './calculation.js'
onmessage=({data})=>calculate(data,message=>postMessage(message))
