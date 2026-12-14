package es.mundocomida.pantallas;
import android.app.*;
import android.content.*;
import android.graphics.Color;
import android.os.Bundle;
import android.net.Uri;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import java.util.Locale;
public class Player extends Activity {
 SharedPreferences prefs;
 WebView view;
 String base;
 public void onCreate(Bundle b){
  super.onCreate(b);
  getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
  prefs=getSharedPreferences("screen",MODE_PRIVATE);
  base=prefs.getString("base","");
  if(base.isEmpty())configure();else start();
 }
 void configure(){
  if(view!=null){view.stopLoading();view.destroy();view=null;}
  LinearLayout box=new LinearLayout(this);box.setOrientation(LinearLayout.VERTICAL);box.setGravity(Gravity.CENTER);
  box.setBackgroundColor(Color.rgb(16,46,49));
  TextView title=new TextView(this);title.setText("Mundo Comida TV   ·   Dirección del panel");title.setTextSize(24);
  EditText address=new EditText(this);address.setSingleLine(true);address.setHint("https://tv.ejemplo.es");address.setText(base.isEmpty()?"https://gestiontv.bebyte.net":base);address.setEms(30);
  Button button=new Button(this);button.setText("Conectar");
  button.setOnClickListener(v->{
   String s=address.getText().toString().trim();if(!s.startsWith("https://"))s="https://"+s;
   Uri u=Uri.parse(s);
   if(u.getHost()==null||u.getHost().isEmpty()||u.getUserInfo()!=null||!u.getHost().matches("[A-Za-z0-9.-]+")||!u.getEncodedAuthority().matches("[A-Za-z0-9.-]+(:[0-9]{1,5})?")){address.setError("Introduce un dominio HTTPS válido");return;}
   base="https://"+u.getEncodedAuthority().toLowerCase(Locale.ROOT);
   prefs.edit().putString("base",base).apply();start();
  });
  box.addView(title);box.addView(address);box.addView(button);setContentView(box);address.requestFocus();
 }
 void start(){
  view=new WebView(this);view.setBackgroundColor(Color.rgb(16,46,49));setContentView(view);
  WebSettings w=view.getSettings();w.setJavaScriptEnabled(true);w.setDomStorageEnabled(true);w.setMediaPlaybackRequiresUserGesture(false);w.setAllowFileAccess(false);w.setAllowContentAccess(false);w.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
  CookieManager.getInstance().setAcceptCookie(true);
  view.setWebViewClient(new WebViewClient(){
   public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){return !r.getUrl().toString().equals(base+"/tv");}
   public void onReceivedError(WebView w,WebResourceRequest r,WebResourceError e){if(r.isForMainFrame())w.postDelayed(()->{if(view==w)w.loadUrl(base+"/tv");},10000);}
  });
  view.loadUrl(base+"/tv");
 }
 public void onWindowFocusChanged(boolean focus){super.onWindowFocusChanged(focus);if(focus)getWindow().getDecorView().setSystemUiVisibility(5894);}
 public void onBackPressed(){if(view==null){finish();return;}new AlertDialog.Builder(this).setTitle("Mundo Comida TV").setItems(new String[]{"Continuar","Cambiar servidor","Salir"},(d,i)->{if(i==1)configure();if(i==2)finish();}).show();}
 protected void onPause(){CookieManager.getInstance().flush();super.onPause();}
 protected void onDestroy(){if(view!=null)view.destroy();super.onDestroy();}
}
