package com.hongdu.ccs.cookiesync;

import android.webkit.CookieManager;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * 把 WebView 内存中的 Cookie 写入磁盘。
 *
 * Android 的 CookieManager 默认只把 Cookie 放在内存里，只有调用 flush() 才会落盘；
 * 进程被系统回收或用户划掉 App 之后，未落盘的会话 Cookie 就丢了 —— 表现就是「重开 App 要重新登录」。
 */
@CapacitorPlugin(name = "CookieSync")
public class CookieSyncPlugin extends Plugin {

    @PluginMethod
    public void persist(PluginCall call) {
        try {
            CookieManager manager = CookieManager.getInstance();
            manager.setAcceptCookie(true);
            // flush 需要在主线程（Looper）上执行
            getActivity().runOnUiThread(() -> {
                manager.flush();
                call.resolve();
            });
        } catch (Exception e) {
            call.reject("cookie flush failed: " + e.getMessage(), e);
        }
    }
}
