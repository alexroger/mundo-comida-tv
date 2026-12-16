package es.mundocomida.pantallas;

import android.content.*;
import android.util.Log;

/** Entry point only for a configured, opted-in TV. No polling service. */
public final class Boot extends BroadcastReceiver {
 public void onReceive(Context context, Intent intent) {
  if (Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) open(context, "boot");
 }
 static boolean enabled(Context context) {
  SharedPreferences prefs=context.getSharedPreferences("screen",Context.MODE_PRIVATE);
  return prefs.getBoolean("automatic",false) && !prefs.getString("base","").isEmpty();
 }
 static void open(Context context, String reason) {
  if(!enabled(context))return;
  Intent launch=new Intent(context,Player.class)
    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_SINGLE_TOP|Intent.FLAG_ACTIVITY_CLEAR_TOP)
    .putExtra("start",reason);
  try{context.startActivity(launch);}
  catch(SecurityException|ActivityNotFoundException e){Log.w("MundoTV","Inicio automático no disponible");}
 }
}
