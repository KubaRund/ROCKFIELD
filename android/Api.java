package cz.rockfield.guide;

import java.io.*;
import java.net.*;
import java.util.*;

final class Api {
    static final class Response{
        final String text;
        final int status;
        Response(int status,String text){this.status=status;this.text=text;}
    }
    static Response send(String url,String method,String body,String token) throws IOException {
        URL dest=new URL(url);
        boolean loopback=Arrays.asList("127.0.0.1","localhost","10.0.2.2").contains(dest.getHost());
        if(!("https".equals(dest.getProtocol())||loopback&&"http".equals(dest.getProtocol()))||
            dest.getUserInfo()!=null||!dest.getPath().startsWith("/api/v1/")||
            !Arrays.asList("GET","POST","PUT","DELETE").contains(method))throw new IOException();
        HttpURLConnection conn=(HttpURLConnection)dest.openConnection();
        try{
            conn.setInstanceFollowRedirects(false);
            conn.setUseCaches(false);
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(18000);
            conn.setRequestMethod(method);
            if(!token.isEmpty())conn.setRequestProperty("Authorization","Bearer "+token);
            if(!"GET".equals(method)){
                byte[] bytes=(body.isEmpty()?"{}":body).getBytes("UTF-8");
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type","application/json");
                conn.setFixedLengthStreamingMode(bytes.length);
                try(OutputStream out=conn.getOutputStream()){out.write(bytes);}
            }
            int status=conn.getResponseCode();
            try(InputStream in=status>=400?conn.getErrorStream():conn.getInputStream()){
                if(in==null)return new Response(status,"{}");
                ByteArrayOutputStream data=new ByteArrayOutputStream();
                byte[] buf=new byte[16384];
                for(int n;(n=in.read(buf))!=-1;){
                    if(data.size()+n>16*1024*1024)throw new IOException();
                    data.write(buf,0,n);
                }
                return new Response(status,data.toString("UTF-8"));
            }
        }finally{conn.disconnect();}
    }
}
