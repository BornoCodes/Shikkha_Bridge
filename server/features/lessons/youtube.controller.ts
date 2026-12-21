import {
  Controller,
  Get,
  Header,
  Headers,
  Post,
  Query,
  Redirect,
  Res,
} from "@nestjs/common";
import { AuthService } from "../accounts/accounts.service";
import { YouTubeCaptions } from "./youtube-captions";
import { LessonMaterials } from "./lesson-materials";
import { TranscriptApi } from "./transcript-api";

@Controller("api")
export class YouTubeController {
  constructor(
    private readonly authService: AuthService,
    private readonly youtube: YouTubeCaptions,
    private readonly materials: LessonMaterials,
    private readonly transcriptApi: TranscriptApi,
  ) {}
  @Get("youtube/connection")
  @Header("Cache-Control", "no-store")
  async youtubeConnection(@Headers("authorization") auth?: string) {
    const account = await this.authService.auth(auth, "teacher");
    return {
      ...(await this.youtube.status(account.id)),
      transcriptApiConfigured: await this.transcriptApi.configured(),
    };
  }

  @Post("youtube/connect")
  @Header("Cache-Control", "no-store")
  async youtubeConnect(
    @Res({ passthrough: true })
    response: { setHeader: (name: string, value: string) => void },
    @Headers("authorization") auth?: string,
  ) {
    const connection = await this.youtube.authorize(
      await this.authService.auth(auth, "teacher"),
    );
    response.setHeader("Set-Cookie", connection.cookie);
    return { url: connection.url };
  }

  @Get("youtube/callback")
  @Header("Cache-Control", "no-store")
  @Header("Referrer-Policy", "no-referrer")
  @Header(
    "Set-Cookie",
    "sb_youtube=; Path=/api/youtube/callback; HttpOnly; SameSite=Lax; Max-Age=0",
  )
  @Redirect("/#publish", 303)
  async youtubeCallback(
    @Query("state") state?: string,
    @Query("code") code?: string,
    @Headers("cookie") cookies?: string,
  ) {
    try {
      const teacher = await this.youtube.connect(
        typeof state === "string" ? state : "",
        typeof code === "string" ? code : "",
        cookies ?? "",
      );
      await this.materials.resumeTeacher(teacher);
      return { url: "/?youtube=connected#publish" };
    } catch {
      return { url: "/?youtube=retry#publish" };
    }
  }

  @Post("youtube/disconnect")
  async youtubeDisconnect(@Headers("authorization") auth?: string) {
    return this.youtube.disconnect(
      (await this.authService.auth(auth, "teacher")).id,
    );
  }
}
