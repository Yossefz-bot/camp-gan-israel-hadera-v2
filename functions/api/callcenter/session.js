import {getUser} from './_userauth.js';
export async function onRequestGet({request,env}){const user=await getUser(request,env);return Response.json({authenticated:Boolean(user),user:user?{id:user.id,name:user.name,role:user.role}:null},{headers:{'cache-control':'no-store'}})}
