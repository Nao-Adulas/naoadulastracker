import React from "react";

interface SantaRunLoaderProps {
  text?: string;
}

export function SantaRunLoader({ text = "buscando histórico" }: SantaRunLoaderProps) {
  return (
    <div className="santa-run-loader" role="status" aria-label={text}>
      <div className="santa-run-stage">
        <div className="run">
          <div className="footPrint">
            <div></div>
          </div>
          <div className="body-a">
            <div className="body-b">
              <div className="head"></div>
              <div className="body">
                <div className="left">
                  <div className="hip">
                    <div className="leg">
                      <div className="knee">
                        <div className="shank"></div>
                      </div>
                    </div>
                  </div>
                  <div className="sholder">
                    <div className="arm">
                      <div className="f-arm">
                        <div className="hand">
                          <div className="finger"></div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                <div className="right">
                  <div className="hip">
                    <div className="leg">
                      <div className="knee">
                        <div className="shank"></div>
                      </div>
                    </div>
                  </div>
                  <div className="sholder">
                    <div className="arm">
                      <div className="f-arm">
                        <div className="hand">
                          <div className="finger"></div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="santa-runner-text">{text}</div>
    </div>
  );
}
