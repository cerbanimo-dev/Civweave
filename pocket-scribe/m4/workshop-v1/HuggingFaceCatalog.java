package org.kingdom.pocketscribe;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

/** Fixed-origin, read-only public Hub metadata. No credentials or project content. */
public final class HuggingFaceCatalog {
    private static final String HUB="https://huggingface.co";
    private static final long MIN=64_000_000L,MAX=6_000_000_000L;
    private static final String REPO="[A-Za-z0-9._-]+/[A-Za-z0-9._-]+";
    private static String enc(String s)throws Exception{return URLEncoder.encode(s,"UTF-8").replace("+","%20");}
    private static Object get(String path)throws Exception{
        HttpURLConnection c=(HttpURLConnection)new URL(HUB+path).openConnection();
        c.setInstanceFollowRedirects(false);c.setConnectTimeout(12000);c.setReadTimeout(15000);
        c.setRequestProperty("Accept","application/json");
        try{
            if(c.getResponseCode()!=200)throw new IOException("Hugging Face catalog returned HTTP "+c.getResponseCode());
            ByteArrayOutputStream out=new ByteArrayOutputStream();
            try(InputStream in=c.getInputStream()){
                byte[] buf=new byte[8192];int n;
                while((n=in.read(buf))!=-1){out.write(buf,0,n);if(out.size()>2_000_000)throw new IOException("Catalog response too large");}
            }
            return new JSONTokener(out.toString("UTF-8")).nextValue();
        }finally{c.disconnect();}
    }
    private static boolean validRepo(String repo){return repo.matches(REPO)&&!repo.contains("..");}
    private static boolean openModel(JSONObject m){
        Object gated=m.opt("gated");
        return !m.optBoolean("private",false)&&!m.optBoolean("disabled",false)&&(gated==null||gated==JSONObject.NULL||Boolean.FALSE.equals(gated));
    }
    public static JSONObject search(String input)throws Exception{
        String q=input.trim();
        if(q.length()<1||q.length()>100||!q.matches("[A-Za-z0-9 ._/-]+"))throw new IOException("Enter a model name or owner/repository (not a sermon or private text)");
        JSONArray rows=new JSONArray();
        if(validRepo(q)){
            JSONObject exact=(JSONObject)get("/api/models/"+q+"?blobs=true");
            if(openModel(exact))rows.put(new JSONObject().put("id",q).put("downloads",exact.optLong("downloads")));
        }else{
            JSONArray result=(JSONArray)get("/api/models?filter=gguf&search="+enc(q)+"&sort=downloads&direction=-1&limit=24");
            for(int i=0;i<result.length()&&rows.length()<24;i++){
                JSONObject m=result.optJSONObject(i);if(m==null||!openModel(m))continue;
                String id=m.optString("id",m.optString("modelId",""));if(!validRepo(id))continue;
                String pipeline=m.optString("pipeline_tag","");
                if(!pipeline.isEmpty()&&!pipeline.equals("text-generation")&&!pipeline.equals("text2text-generation"))continue;
                rows.put(new JSONObject().put("id",id).put("downloads",m.optLong("downloads")));
            }
        }
        return new JSONObject().put("models",rows);
    }
    public static JSONObject files(String repo)throws Exception{
        if(!validRepo(repo))throw new IOException("Invalid model repository");
        JSONObject info=(JSONObject)get("/api/models/"+repo+"?blobs=true");
        if(!openModel(info))throw new IOException("Private, gated or disabled models are not supported");
        String sha=info.optString("sha","");if(!sha.matches("[a-fA-F0-9]{40}"))throw new IOException("Model revision unavailable");
        JSONArray siblings=info.optJSONArray("siblings"),out=new JSONArray();
        if(siblings==null)return new JSONObject().put("files",out);
        ArrayList<JSONObject> ranked=new ArrayList<>();
        for(int i=0;i<siblings.length();i++){
            JSONObject f=siblings.optJSONObject(i);if(f==null)continue;
            String name=f.optString("rfilename"),lower=name.toLowerCase(Locale.ROOT);
            if(!name.matches("[A-Za-z0-9._/-]+")||name.contains("..")||name.startsWith("/")||!lower.endsWith(".gguf")||lower.contains("mmproj")||lower.matches(".*-[0-9]{5}-of-[0-9]{5}\\.gguf"))continue;
            JSONObject lfs=f.optJSONObject("lfs");if(lfs==null)continue;
            String digest=lfs.optString("sha256",lfs.optString("oid","")).replaceFirst("^sha256:","");
            long size=f.optLong("size",lfs.optLong("size",-1));
            if(!digest.matches("[a-fA-F0-9]{64}")||size<MIN||size>MAX)continue;
            ranked.add(new JSONObject().put("name",name).put("size",size).put("sha256",digest.toLowerCase(Locale.ROOT)).put("url",HUB+"/"+repo+"/resolve/"+sha+"/"+name));
        }
        ranked.sort(Comparator.<JSONObject>comparingInt(x->x.optString("name").toLowerCase(Locale.ROOT).contains("q4_k_m")?0:1).thenComparingLong(x->x.optLong("size")));
        for(JSONObject row:ranked)if(out.length()<60)out.put(row);
        return new JSONObject().put("repo",repo).put("revision",sha).put("files",out);
    }
}
