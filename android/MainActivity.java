package cz.rockfield.guide;

import android.Manifest;
import android.app.Activity;
import android.os.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.location.*;
import android.net.*;
import android.print.PrintManager;
import android.view.*;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private static final String HOME = "https://rockfield.invalid/";
    private WebView web;
    private final ExecutorService pool = Executors.newFixedThreadPool(3);
    private final Handler ui = new Handler(Looper.getMainLooper());
    private ValueCallback<Uri[]> chooser;
    private String pendingSave;
    private int locationRequest;
    private LocationListener listener;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        web = new WebView(this);
        android.widget.FrameLayout frame=new android.widget.FrameLayout(this);
        frame.addView(web);
        setContentView(frame);
        frame.setOnApplyWindowInsetsListener((v,i)->{
            v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),
                i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());
            return i.consumeSystemWindowInsets();
        });
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setGeolocationEnabled(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptCookie(false);
        web.addJavascriptInterface(new Bridge(), "Rockfield");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){
                return !r.isForMainFrame()||!(HOME+"index.html").equals(r.getUrl().toString());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView w,WebResourceRequest r){
                String url=r.getUrl().toString();
                if(url.startsWith(HOME)){
                    String name=url.substring(HOME.length());
                    if(name.matches("[a-z]+\\.(mjs|css|html)")){
                        String mime=name.endsWith(".mjs")?"text/javascript":
                            name.endsWith(".css")?"text/css":"text/html";
                        try{
                            Map<String,String> headers=new HashMap<>();
                            headers.put("Content-Security-Policy",
                              "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src data: blob:; frame-src 'none'; base-uri 'none'; form-action 'none'");
                            headers.put("X-Content-Type-Options","nosniff");
                            return new WebResourceResponse(mime,"UTF-8",200,"OK",headers,getAssets().open(name));
                        }catch(IOException ignored){}
                    }
                }
                return new WebResourceResponse("text/plain","UTF-8",403,"Forbidden",null,null);
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView w,ValueCallback<Uri[]> callback,
                                                        FileChooserParams params){
                if(chooser!=null)chooser.onReceiveValue(null);
                chooser=callback;
                Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
                i.setType(Arrays.toString(params.getAcceptTypes()).contains("image")?"image/*":"*/*");
                startActivityForResult(i,11);
                return true;
            }
        });
        web.loadUrl(HOME+"index.html");
        if(Build.VERSION.SDK_INT>=33){
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT,this::onBackPressed);
        }
    }
    @Override public void onBackPressed(){
        web.evaluateJavascript("window.goBack && window.goBack()", result->{
            if(!"true".equals(result))moveTaskToBack(true);
        });
    }
    @Override public void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        Uri uri=result==RESULT_OK&&data!=null?data.getData():null;
        if(uri!=null&&!"content".equals(uri.getScheme()))uri=null;
        if(code==11&&chooser!=null){
            chooser.onReceiveValue(uri==null?null:new Uri[]{uri});
            chooser=null;
        }else if(code==12){
            final String content=pendingSave;
            pendingSave=null;
            if(uri!=null&&content!=null){
                final Uri destination=uri;
                pool.submit(()->{
                    try(OutputStream out=getContentResolver().openOutputStream(destination,"wt")){
                        out.write(content.getBytes("UTF-8"));
                        toast("Záloha uložena");
                    }catch(Exception e){toast("Zálohu se nepodařilo uložit");}
                });
            }
        }
    }
    private void toast(String message){
        ui.post(()->Toast.makeText(this,message,Toast.LENGTH_SHORT).show());
    }
    private void reply(int id,int status,String text){
        ui.post(()->{
            if(!isDestroyed())web.evaluateJavascript("window.rfReply("+id+","+status+","+
                JSONObject.quote(text)+")",null);
        });
    }
    private boolean foreground;
    @Override public void onResume(){super.onResume();foreground=true;web.onResume();}
    @Override public void onPause(){
        foreground=false;
        if(listener!=null)finishPosition(null);
        web.onPause();
        super.onPause();
    }
    @Override public void onDestroy(){
        ui.removeCallbacksAndMessages(null);
        pool.shutdownNow();
        web.destroy();
        super.onDestroy();
    }
    private void finishPosition(Location loc){
        if(listener!=null)getSystemService(LocationManager.class).removeUpdates(listener);
        listener=null;
        if(locationRequest==0)return;
        if(loc==null)reply(locationRequest,403,"{}");
        else reply(locationRequest,200,"{\"lat\":"+loc.getLatitude()+",\"lon\":"+loc.getLongitude()+"}");
        locationRequest=0;
    }
    @Override public void onRequestPermissionsResult(int code,String[] perms,int[] results){
        super.onRequestPermissionsResult(code,perms,results);
        if(code==13)ui.postDelayed(()->position(false),300);
    }
    private void position(boolean ask){
        if(!foreground){finishPosition(null);return;}
        boolean fine=checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED;
        if(!fine&&checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)!=PackageManager.PERMISSION_GRANTED){
            if(ask)requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION},13);
            else finishPosition(null);
            return;
        }
        try{
            LocationManager lm=getSystemService(LocationManager.class);
            String provider=lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)?
                LocationManager.NETWORK_PROVIDER:LocationManager.GPS_PROVIDER;
            if(!lm.isProviderEnabled(provider)||(!fine&&LocationManager.GPS_PROVIDER.equals(provider))){
                finishPosition(null);return;
            }
            listener=new LocationListener(){
                public void onLocationChanged(Location l){finishPosition(l);}
                public void onStatusChanged(String p,int s,Bundle b){}
                public void onProviderEnabled(String p){}
                public void onProviderDisabled(String p){finishPosition(null);}
            };
            int current=locationRequest;
            lm.requestSingleUpdate(provider,listener,Looper.getMainLooper());
            ui.postDelayed(()->{if(locationRequest==current)finishPosition(null);},15000);
        }catch(RuntimeException e){finishPosition(null);}
    }
    public final class Bridge {
        @JavascriptInterface public String version(){
            try{return getPackageManager().getPackageInfo(getPackageName(),0).versionName;}
            catch(PackageManager.NameNotFoundException e){return "";}
        }
        @JavascriptInterface public void restart(){
            ui.post(()->web.loadUrl(HOME+"index.html"));
        }
        @JavascriptInterface public boolean wifi(){
            ConnectivityManager cm=getSystemService(ConnectivityManager.class);
            NetworkCapabilities n=cm.getNetworkCapabilities(cm.getActiveNetwork());
            return n!=null&&n.hasTransport(NetworkCapabilities.TRANSPORT_WIFI);
        }
        @JavascriptInterface public void locate(int id){
            ui.post(()->{
                if(locationRequest!=0){reply(id,409,"{}");return;}
                locationRequest=id;
                position(true);
            });
        }
        @JavascriptInterface public void request(int id,String url,String method,String body,String token){
            pool.submit(()->{
                try{
                    Api.Response res=Api.send(url,method,body,token);
                    reply(id,res.status,res.text);
                }catch(Exception e){reply(id,503,"{\"error\":\"Spojení se serverem selhalo.\"}");}
            });
        }
        @JavascriptInterface public void printPage(){
            ui.post(()->getSystemService(PrintManager.class).print("ROCKFIELD",
                web.createPrintDocumentAdapter("ROCKFIELD"),null));
        }
        @JavascriptInterface public void share(String text){
            ui.post(()->startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND)
                .setType("text/plain").putExtra(Intent.EXTRA_TEXT,text),"Sdílet výběr")));
        }
        @JavascriptInterface public void save(String name,String text){
            ui.post(()->{
                pendingSave=text;
                startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType("application/json")
                    .putExtra(Intent.EXTRA_TITLE,"rockfield-vyber.json".equals(name)?name:"rockfield-denik.json"),12);
            });
        }
    }
}
