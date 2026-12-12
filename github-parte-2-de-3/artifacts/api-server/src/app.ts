import express, { type Express } from "express";
import { ZodError } from "zod";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(express.json({limit:"100kb"}));
app.use(express.urlencoded({ extended: true }));

app.use("/api",(req,res,next)=>{
  res.setHeader("X-Content-Type-Options","nosniff");
  if(!["GET","HEAD","OPTIONS"].includes(req.method)&&req.headers["sec-fetch-site"]==="cross-site"){res.status(403).json({error:"Origem não autorizada."});return;}next();
}, router);
app.use((err:any,req:express.Request,res:express.Response,_next:express.NextFunction)=>{
  if(err instanceof ZodError){res.status(400).json({error:"Dados inválidos. Confira os campos.",fields:err.issues.map(i=>({path:i.path,message:i.message}))});return;}
  if(err.code==="23505"){res.status(409).json({error:"Já existe um registro com este vínculo ou e-mail."});return;}
  const status=Number(err.status)||500;
  if(status===500)req.log.error({errorType:err.name},"Falha interna");
  res.status(status).json({error:status===500?"Não foi possível concluir a operação.":err.message});
});

export default app;
