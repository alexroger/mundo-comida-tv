package es.mundocomida.pantallas;
import android.app.*;
import android.content.*;
import android.graphics.Color;
import android.os.*;
import android.provider.Settings;
import android.net.Uri;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.util.Locale;
public class Player extends Activity {
 SharedPreferences prefs;
 WebView view;
 String base;
 boolean visible,armed,registered;
 long pausedAt;
 final BroadcastReceiver wake=new BroadcastReceiver(){
  public void onReceive(Context c,Intent intent){
   if(view==null||isFinishing()||!Boot.enabled(c))return;
   if(Intent.ACTION_SCREEN_OFF.equals(intent.getAction())){
    // Ignore a wake if another app was already in use before standby.
    armed=visible||(pausedAt>0&&SystemClock.elapsedRealtime()-pausedAt<2500);
   }else if(Intent.ACTION_SCREEN_ON.equals(intent.getAction())&&armed){
    armed=false;
    if(!visible)Boot.open(c,"wake");
   }
  }
 };
 void powerSettings(){
  try{
   startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,Uri.parse("package:"+getPackageName())));
  }catch(ActivityNotFoundException|SecurityException e){
   Toast.makeText(this,"Este televisor no ofrece el permiso en Ajustes.",Toast.LENGTH_LONG).show();
  }
 }
 void startupDialog(){
  final boolean active=Boot.enabled(this);
  final String permission=Settings.canDrawOverlays(this)?"Permitido":"Sin conceder";
  new AlertDialog.Builder(this).setTitle("Inicio automático")
   .setMessage("Al arrancar y al salir del modo de espera · "+(active?"Activado":"Desactivado")+
    "\n\nMostrar sobre otras aplicaciones · "+permission+
    "\nAlgunos modelos necesitan este permiso para abrir el reproductor en segundo plano. La aplicación no dibuja ventanas sobre otras aplicaciones. El televisor puede limitar el inicio.")
   .setPositiveButton(active?"Desactivar":"Activar",(d,i)->{
    prefs.edit().putBoolean("automatic",!active).apply();armed=false;
    if(view!=null)start();
   }).setNeutralButton("Ver permiso",(d,i)->powerSettings()).setNegativeButton("Volver",null).show();
 }
 void dispose(){
  WebView old=view;view=null;
  if(old!=null){old.stopLoading();if(old.getParent() instanceof ViewGroup)((ViewGroup)old.getParent()).removeView(old);old.destroy();}
 }
 public void onCreate(Bundle b){
  super.onCreate(b);
  getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
  prefs=getSharedPreferences("screen",MODE_PRIVATE);
  base=prefs.getString("base","");
  IntentFilter filter=new IntentFilter(Intent.ACTION_SCREEN_ON);filter.addAction(Intent.ACTION_SCREEN_OFF);
  if(Build.VERSION.SDK_INT>=33)registerReceiver(wake,filter,Context.RECEIVER_NOT_EXPORTED);
  else registerReceiver(wake,filter);
  registered=true;
  if(base.isEmpty())configure();else start();
 }
 void configure(){
  dispose();armed=false;
  LinearLayout box=new LinearLayout(this);box.setOrientation(LinearLayout.VERTICAL);box.setGravity(Gravity.CENTER);
  box.setBackgroundColor(Color.rgb(16,46,49));
  TextView title=new TextView(this);title.setText("Mundo Comida TV 2   ·   Dirección del panel");title.setTextSize(24);
  EditText address=new EditText(this);address.setSingleLine(true);address.setHint("https://tv.ejemplo.es");address.setText(base.isEmpty()?"https://gestiontv.bebyte.net":base);address.setEms(30);
  CheckBox automatic=new CheckBox(this);
  automatic.setTextColor(Color.WHITE);
  automatic.setText("Iniciar al encender la TV y volver del modo de espera");
  automatic.setChecked(prefs.getBoolean("automatic",true));
  Button button=new Button(this);button.setText("Conectar");
  button.setOnClickListener(v->{
   String s=address.getText().toString().trim();if(!s.startsWith("https://"))s="https://"+s;
   Uri u=Uri.parse(s);
   if(u.getHost()==null||u.getHost().isEmpty()||u.getUserInfo()!=null||!u.getHost().matches("[A-Za-z0-9.-]+")||!u.getEncodedAuthority().matches("[A-Za-z0-9.-]+(:[0-9]{1,5})?")){address.setError("Introduce un dominio HTTPS válido");return;}
   base="https://"+u.getEncodedAuthority().toLowerCase(Locale.ROOT);
   prefs.edit().putString("base",base).putBoolean("automatic",automatic.isChecked()).apply();start();
   if(automatic.isChecked()&&Build.VERSION.SDK_INT>=29&&!Settings.canDrawOverlays(this))startupDialog();
  });
  box.addView(title);box.addView(address);box.addView(automatic);box.addView(button);setContentView(box);address.requestFocus();
 }
 void start(){
  dispose();
  view=new WebView(this);view.setBackgroundColor(Color.rgb(16,46,49));setContentView(view);
  WebSettings w=view.getSettings();w.setJavaScriptEnabled(true);w.setDomStorageEnabled(true);w.setMediaPlaybackRequiresUserGesture(false);w.setAllowFileAccess(false);w.setAllowContentAccess(false);w.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  String reason="boot".equals(getIntent().getStringExtra("start"))?"boot":"manual";
  w.setUserAgentString(w.getUserAgentString()+" MundoTV/2.0 "+(getPackageManager().hasSystemFeature("amazon.hardware.fire_tv")?"FireTV":"AndroidTV")+" Auto/"+(Boot.enabled(this)?"on":"off")+" Start/"+reason);
  CookieManager.getInstance().setAcceptCookie(true);
  view.setWebViewClient(new WebViewClient(){
   public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){return !r.getUrl().toString().equals(base+"/tv");}
   private final Runnable retry=()->{if(view!=null)view.loadUrl(base+"/tv");};
   private void reconnect(WebView w){if(view!=w)return;w.removeCallbacks(retry);w.postDelayed(retry,10000);}
   public void onPageStarted(WebView w,String url,android.graphics.Bitmap icon){w.removeCallbacks(retry);}
   public void onPageFinished(WebView w,String url){CookieManager.getInstance().flush();}
   public void onReceivedError(WebView w,WebResourceRequest r,WebResourceError e){if(r.isForMainFrame())reconnect(w);}
   public void onReceivedHttpError(WebView w,WebResourceRequest r,WebResourceResponse e){if(r.isForMainFrame()&&e.getStatusCode()>=500)reconnect(w);}
  });
  view.loadUrl(base+"/tv");
 }
 public void onWindowFocusChanged(boolean focus){super.onWindowFocusChanged(focus);if(focus)getWindow().getDecorView().setSystemUiVisibility(5894);}
 public void onBackPressed(){
  if(view==null){finish();return;}
  new AlertDialog.Builder(this).setTitle("Mundo Comida TV 2")
   .setItems(new String[]{"Continuar","Inicio automático","Comprobar actualización web","Cambiar servidor","Salir"},(d,i)->{
    if(i==1)startupDialog();
    if(i==2&&view!=null)view.reload();
    if(i==3)configure();
    if(i==4){armed=false;finish();}
   }).show();
 }
 protected void onResume(){
  super.onResume();visible=true;armed=false;
  if(view!=null){view.onResume();view.evaluateJavascript("window.dispatchEvent(new Event('mundotvresume'))",null);}
 }
 protected void onPause(){
  visible=false;pausedAt=SystemClock.elapsedRealtime();
  if(view!=null)view.onPause();
  CookieManager.getInstance().flush();super.onPause();
 }
 protected void onDestroy(){
  if(registered)unregisterReceiver(wake);
  dispose();super.onDestroy();
 }
}
